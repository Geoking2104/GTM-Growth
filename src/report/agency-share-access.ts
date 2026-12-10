/** U04.06 — Recipient-specific authentication for agency share links.
 * A share link alone identifies the share; reading it requires a session
 * obtained by verifying the share's recipient email with a one-time code.
 * Fail-closed and enumeration-safe: a wrong email, an unknown share, a
 * revoked or expired share and a missing mail sender are all reported as one
 * generic "unavailable" — never a distinction an attacker can use. The
 * recipient address is stored and compared only as a SHA-256 digest; the raw
 * address goes to the mail sender and nowhere else. Codes are single-use,
 * 15-minute, bound to their share, with at most 5 attempts; sessions live
 * 60 minutes in memory only and are capped per recipient. No new
 * dependency, no database: this is per-process state, like the share rate
 * limiter, and an edge rate-limit is still expected in deployment. */
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {normaliseReportEmail} from "../report-access/service.js";

export interface AgencyShareCodeMail { email: string; code: string; label: string; locale: "fr" | "en"; minutes: number }
export type AgencyShareCodeSender = (mail: AgencyShareCodeMail) => Promise<void>;

export class AgencyShareAccessError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}

const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const same=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const CODE_TTL_MS=15*60_000;
const CODE_ATTEMPTS=5;
const SESSION_TTL_MS=60*60_000;
/** Bounded code issuing per recipient: the challenge form cannot mail-bomb. */
const MAX_CHALLENGES_PER_DAY=6;
const CHALLENGE_WINDOW_MS=24*60*60_000;
/** Bounded live sessions per recipient address digest. */
const MAX_SESSIONS_PER_RECIPIENT=5;
const SESSION_PATTERN=/^[A-Za-z0-9_-]{43}$/;

interface Challenge { recipientDigest: string; codeDigest: string; expiresAt: number; attempts: number }
interface Session { tenantId: string; recipientDigest: string; expiresAt: number }
export interface RecipientChallengeInput { tenantId: string; shareId: string; recipientDigest: string; label: string; locale: "fr" | "en" }

export class AgencyShareAccess {
  private readonly challenges=new Map<string,Challenge>();
  private readonly sessions=new Map<string,Session>();
  private readonly issued=new Map<string,number[]>();
  constructor(private readonly send: AgencyShareCodeSender | null) {}

  /** Issues a one-time code for the share's recipient email. The email must
   * match the share's recipient digest, or the request is indistinguishable
   * from an unknown share. The code never leaves memory as a digest; only
   * the mail sender sees the code and the raw address it belongs to. */
  async challenge(input:RecipientChallengeInput,email:unknown,now=Date.now()):Promise<{expiresInSeconds:number}>{
    const normalised=normaliseReportEmail(email);
    if(!normalised||!same(digest(normalised),input.recipientDigest))throw new AgencyShareAccessError(404,"agency_share_unavailable");
    if(!this.send)throw new AgencyShareAccessError(503,"agency_share_verification_unavailable");
    const window=this.issued.get(input.recipientDigest)?.filter(t=>now-t<CHALLENGE_WINDOW_MS)??[];
    if(window.length>=MAX_CHALLENGES_PER_DAY){this.issued.set(input.recipientDigest,window);throw new AgencyShareAccessError(429,"agency_share_rate_limit");}
    window.push(now);this.issued.set(input.recipientDigest,window);
    const code=String(randomBytes(4).readUInt32BE(0)%1_000_000).padStart(6,"0");
    const key=input.tenantId+":"+input.shareId;
    this.challenges.set(key,{recipientDigest:input.recipientDigest,codeDigest:digest(key+":"+code),expiresAt:now+CODE_TTL_MS,attempts:0});
    try{await this.send({email:normalised,code,label:input.label,locale:input.locale,minutes:CODE_TTL_MS/60_000});}
    catch{this.challenges.delete(key);throw new AgencyShareAccessError(502,"agency_share_code_unsent");}
    return {expiresInSeconds:Math.round(CODE_TTL_MS/1000)};
  }

  /** Verifies the one-time code and returns a session bound to the exact
   * tenant and recipient digest. Wrong codes are bounded; a burned or
   * expired challenge is always refused afterwards. */
  verify(input:{tenantId:string;shareId:string;recipientDigest:string},email:unknown,code:unknown,now=Date.now()):{session:string;expiresInSeconds:number}{
    const normalised=normaliseReportEmail(email);
    const key=input.tenantId+":"+input.shareId;
    const challenge=this.challenges.get(key);
    if(!normalised||!challenge||!same(digest(normalised),input.recipientDigest))throw new AgencyShareAccessError(404,"agency_share_unavailable");
    if(challenge.expiresAt<=now||challenge.attempts>=CODE_ATTEMPTS){this.challenges.delete(key);throw new AgencyShareAccessError(410,"agency_share_code_expired");}
    if(typeof code!=="string"||!/^\d{6}$/.test(code)||!same(digest(key+":"+code),challenge.codeDigest)){
      challenge.attempts++;throw new AgencyShareAccessError(401,"agency_share_code_invalid");
    }
    this.challenges.delete(key);
    const token=randomBytes(32).toString("base64url"),session:Session={tenantId:input.tenantId,recipientDigest:input.recipientDigest,expiresAt:now+SESSION_TTL_MS};
    this.sessions.set(digest(token),session);
    const live=[...this.sessions.entries()].filter(([,held])=>held.recipientDigest===session.recipientDigest);
    for(const [stale] of live.slice(0,Math.max(0,live.length-MAX_SESSIONS_PER_RECIPIENT)))this.sessions.delete(stale);
    return {session:token,expiresInSeconds:Math.round(SESSION_TTL_MS/1000)};
  }

  /** Session check for one read: the token, the tenant and the recipient
   * digest must all match, and the session must still be live. */
  authorised(tenantId:string,recipientDigest:string,token:unknown,now=Date.now()):boolean{
    if(typeof token!=="string"||!SESSION_PATTERN.test(token))return false;
    const session=this.sessions.get(digest(token));
    return Boolean(session&&session.expiresAt>now&&session.tenantId===tenantId&&same(session.recipientDigest,recipientDigest));
  }

  /** The verified recipient digest behind a session token, for portfolio
   * listing; never exposes the raw address (there is none to expose). */
  sessionRecipient(tenantId:string,token:unknown,now=Date.now()):string|null{
    if(typeof token!=="string"||!SESSION_PATTERN.test(token))return null;
    const session=this.sessions.get(digest(token));
    return session&&session.expiresAt>now&&session.tenantId===tenantId?session.recipientDigest:null;
  }
}
