import {el} from "./render.js";
import {LANG} from "./i18n.js";
const L=(fr,en)=>LANG==="fr"?fr:en;
export function renderAgencyShares({api,getReportRef}){
 const root=el("section","app-strip agency-shares"),status=el("p","c-note"),out=el("div"),linkBox=el("div"),form=el("form","decision-form");
 status.setAttribute("role","status");root.append(el("h3","","Agency Client Portal"),el("p","c-note",L("Partagez uniquement la version sélectionnée. Le lien est un secret : toute personne qui le possède peut lire et télécharger ce rapport jusqu’à expiration ou révocation. Aucun accès à la console.","Share only the selected revision. The link is a secret: anyone holding it can read and download this report until expiry or revocation. No console access.")),status,form,linkBox,out);
 const field=(title,input)=>{const l=el("label","decision-field",title);l.append(input);form.append(l);return input;};
 const label=field(L("Libellé interne du partage (sans données personnelles)","Internal share label (no personal data)"),el("input"));label.required=true;label.maxLength=100;
 const days=field(L("Durée en jours (1–30)","Validity in days (1–30)"),el("input"));days.type="number";days.min="1";days.max="30";days.value="7";days.required=true;
 const consent=field(L("Je confirme que cette version peut être transmise au destinataire","I confirm this revision may be disclosed to the recipient"),el("input"));consent.type="checkbox";consent.required=true;
 const create=el("button","btn btn-small",L("Créer un lien secret","Create secret link"));create.type="submit";create.disabled=true;form.append(create);
 function btn(title,fn){const b=el("button","btn btn-small",title);b.type="button";b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};return b;}
 async function refresh(){const d=await api("/decision/agency-shares/list",{});out.replaceChildren();create.disabled=!d.enabled||!d.editable;
  status.textContent=d.enabled?L("Liens privés et révocables","Private revocable links"):L("Partage externe désactivé : l’opérateur doit activer AGENCY_SHARE_ENABLED.","External sharing disabled: operator must enable AGENCY_SHARE_ENABLED.");
  for(const s of d.shares){const row=el("article","free-seo-observation");row.append(el("strong","",s.label+" · v"+s.revision),el("p","c-note",L("Expiration : ","Expires: ")+s.expiresAt+" · "+(s.active?L("Actif","Active"):L("Inactif","Inactive"))));if(s.active||!s.revokedAt)row.append(btn(L("Révoquer","Revoke"),async()=>{if(confirm(L("Révoquer ce lien ?","Revoke this link?"))){await api("/decision/agency-shares/revoke",{id:s.id,confirmed:true});linkBox.replaceChildren();await refresh();}}));out.append(row);}
 }
 form.onsubmit=async e=>{e.preventDefault();linkBox.replaceChildren();create.disabled=true;try{
  const d=await api("/decision/agency-shares/create",{...getReportRef(),label:label.value,days:Number(days.value),confirmed:consent.checked});
  const url=new URL("/agency-portal/",location.origin);url.searchParams.set("lang",LANG==="fr"?"fr":"en");url.hash=d.tenantId+"."+d.token;
  const input=el("input");input.type="text";input.readOnly=true;input.value=url.href;input.setAttribute("aria-label",L("Lien secret à transmettre","Secret link to share"));linkBox.append(el("p","c-note",L("Copiez maintenant : le secret ne sera plus affiché.","Copy now: the secret will not be displayed again.")),input,btn(L("Copier le lien","Copy link"),()=>navigator.clipboard.writeText(input.value)));
  consent.checked=false;await refresh();
 }catch(err){status.textContent=err.message;create.disabled=false;}};
 root.append(btn(L("Actualiser les partages","Refresh shares"),refresh));void refresh().catch(e=>{status.textContent=e.message;});return root;
}
