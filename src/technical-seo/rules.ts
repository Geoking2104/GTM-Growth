import {HtmlDoc,type HtmlNode} from "../geo/html.js";

/** Independent technical SEO catalogue. No points enter the approved GEO grid. */
export const TECHNICAL_RULE_VERSION="technical-static-2";
export type Verdict="pass"|"fail"|"unknown"|"not-applicable";
export type RuleCategory="core"|"accessibility"|"security"|"html"|"images"|"international"|"rendering"|"performance";
type Input={url:string;html:string;headers:Record<string,string>;doc:HtmlDoc;nodes:HtmlNode[]};
type Observation={status:Verdict;count?:number};
type Rule={id:string;category:RuleCategory;severity:"critical"|"warning";en:string;fr:string;fixEn:string;fixFr:string;run:(i:Input)=>Observation};
export type TechnicalFinding={id:string;status:Verdict;count?:number};
const test=(ok:boolean,count?:number):Observation=>({status:ok?"pass":"fail",...(count===undefined?{}:{count})});
const unknown=():Observation=>({status:"unknown"});
const na=():Observation=>({status:"not-applicable"});
const count=(nodes:HtmlNode[],bad:(n:HtmlNode)=>boolean):Observation=>{if(!nodes.length)return na();const n=nodes.filter(bad).length;return test(n===0,n);};
const attr=(n:HtmlNode,k:string)=>Object.hasOwn(n.attrs,k)?n.attrs[k]:"";
const present=(n:HtmlNode,k:string)=>Object.hasOwn(n.attrs,k);
const rel=(n:HtmlNode,v:string)=>attr(n,"rel").toLowerCase().split(/\s+/).includes(v);
const meta=(i:Input,name:string)=>i.doc.all("meta").filter(n=>attr(n,"name").toLowerCase()===name);
const header=(i:Input,k:string)=>i.headers[k]?.trim()??"";
const named=(i:Input,n:HtmlNode)=>Boolean(attr(n,"aria-label").trim()||attr(n,"title").trim()||i.doc.textOf(n).trim()||attr(n,"aria-labelledby").trim());
function validLanguage(v:string){try{return Boolean(v)&&Intl.getCanonicalLocales(v).length===1;}catch{return false;}}
function explicitLabel(i:Input,n:HtmlNode){
 if(attr(n,"aria-label").trim()||attr(n,"title").trim())return true;
 const refs=attr(n,"aria-labelledby").trim().split(/\s+/).filter(Boolean);
 if(refs.length&&refs.every(id=>i.nodes.some(v=>attr(v,"id")===id&&i.doc.textOf(v).trim())))return true;
 const id=attr(n,"id");
 if(id&&i.doc.all("label").some(l=>attr(l,"for")===id&&i.doc.textOf(l).trim()))return true;
 for(let p=n.parent;p;p=p.parent)if(p.tag==="label"&&i.doc.textOf(p).trim())return true;
 return false;
}
const rule=(id:string,category:RuleCategory,severity:Rule["severity"],en:string,fr:string,fixEn:string,fixFr:string,run:Rule["run"]):Rule=>({id,category,severity,en,fr,fixEn,fixFr,run});
const rules:Rule[]=[
 rule("core.title.single","core","critical","One nonempty title","Un titre unique renseigné","Keep one descriptive title in head.","Conserver un titre descriptif dans head.",i=>test(i.doc.all("title").length===1&&!!i.doc.title(),i.doc.all("title").length)),
 rule("core.description.single","core","warning","One nonempty description","Une description unique renseignée","Provide one descriptive metadata value.","Renseigner une seule méta-description.",i=>test(meta(i,"description").length===1&&!!attr(meta(i,"description")[0],"content").trim(),meta(i,"description").length)),
 rule("core.canonical.single","core","critical","One valid canonical declaration","Une déclaration canonical valide","Declare the intended canonical URL once.","Déclarer une seule URL canonique voulue.",i=>{const links=i.doc.all("link").filter(n=>rel(n,"canonical"));if(links.length!==1)return test(false,links.length);try{const u=new URL(attr(links[0],"href"),i.url);return test(!!attr(links[0],"href").trim()&&/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&!u.hash);}catch{return test(false);}}),
 rule("core.indexing.noindex","core","critical","No observed noindex directive","Aucune directive noindex observée","Check intended indexing before changing directives.","Vérifier l'indexation voulue avant modification.",i=>test(![...meta(i,"robots"),...meta(i,"googlebot"),...meta(i,"bingbot")].some(n=>/\bnoindex\b/i.test(attr(n,"content")))&&!/\bnoindex\b/i.test(header(i,"x-robots-tag")))),
 rule("a11y.document.lang","accessibility","warning","Declared language tag","Langue déclarée","Set the page language using a valid language tag.","Déclarer la langue de la page.",i=>test(validLanguage(i.doc.htmlLang()??""))),
 rule("a11y.image.alt","accessibility","warning","Image alt attributes present","Attributs alt présents","Supply meaningful alternatives; use empty alt for decorative images.","Fournir un texte alternatif utile, vide pour une image décorative.",i=>count(i.doc.all("img"),n=>!present(n,"alt"))),
 rule("a11y.id.unique","accessibility","warning","No duplicate IDs","Identifiants HTML uniques","Make IDs unique; update references.","Rendre les identifiants uniques et adapter les références.",i=>{const ids=i.nodes.map(n=>attr(n,"id")).filter(Boolean);return test(new Set(ids).size===ids.length,ids.length-new Set(ids).size);}),
 rule("a11y.form.label","accessibility","warning","Form controls have a static label signal","Signal de libellé statique des champs","Associate visible labels or valid accessible names; verify in browser.","Associer des libellés accessibles et vérifier dans le navigateur.",i=>count(i.nodes.filter(n=>["input","select","textarea"].includes(n.tag)&&!(n.tag==="input"&&["hidden","submit","button","reset","image"].includes(attr(n,"type").toLowerCase()))),n=>!explicitLabel(i,n))),
 rule("a11y.button.name","accessibility","warning","Buttons have a static name signal","Signal de nom statique des boutons","Provide an accessible button name and verify the computed name.","Donner un nom accessible au bouton et vérifier son nom calculé.",i=>count(i.doc.all("button"),n=>!named(i,n))),
 rule("a11y.iframe.title","accessibility","warning","Frames have titles","Titres des cadres","Provide a descriptive iframe title.","Donner un titre descriptif aux iframes.",i=>count(i.doc.all("iframe"),n=>!attr(n,"title").trim())),
 rule("a11y.main.landmark","accessibility","warning","One main landmark signal","Un repère principal","Use one main content landmark; verify the accessibility tree.","Utiliser un repère principal et vérifier l'arbre d'accessibilité.",i=>test(i.nodes.filter(n=>n.tag==="main"||attr(n,"role").toLowerCase()==="main").length===1)),
 rule("a11y.contrast","accessibility","warning","Computed colour contrast","Contraste calculé","Measure computed contrast in an isolated browser.","Mesurer le contraste dans un navigateur isolé.",unknown),
 rule("a11y.keyboard","accessibility","warning","Keyboard and focus behaviour","Navigation clavier et focus","Test interactive keyboard behaviour and focus order.","Tester au clavier les interactions et l'ordre du focus.",unknown),
 rule("security.https","security","critical","HTTPS response URL","URL de réponse HTTPS","Serve the page over valid HTTPS.","Servir la page en HTTPS valide.",i=>test(new URL(i.url).protocol==="https:")),
 rule("security.hsts","security","warning","Positive HSTS max-age","HSTS avec max-age positif","Review HSTS for an HTTPS deployment; enable after validating subdomain requirements.","Vérifier HSTS et les sous-domaines avant activation.",i=>{if(new URL(i.url).protocol!=="https:")return na();const m=/(?:^|;)\s*max-age\s*=\s*(\d+)/i.exec(header(i,"strict-transport-security"));return test(!!m&&Number(m[1])>0);}),
 rule("security.csp","security","warning","Enforcing CSP header present","En-tête CSP actif présent","Review a restrictive CSP; do not treat header presence as security proof.","Vérifier une CSP restrictive, pas seulement sa présence.",i=>test(!!header(i,"content-security-policy"))),
 rule("security.nosniff","security","warning","MIME sniffing disabled","Détection MIME désactivée","Send X-Content-Type-Options: nosniff.","Envoyer X-Content-Type-Options: nosniff.",i=>test(header(i,"x-content-type-options").toLowerCase()==="nosniff")),
 rule("security.referrer-policy","security","warning","Referrer policy declared","Politique référent déclarée","Review a suitable Referrer-Policy for the site.","Vérifier la politique Referrer-Policy.",i=>test(!!header(i,"referrer-policy"))),
 rule("security.frame-policy","security","warning","Frame protection signal","Signal de protection des cadres","Review frame-ancestors or X-Frame-Options against allowed embeds.","Vérifier frame-ancestors ou X-Frame-Options selon les intégrations.",i=>test(/(?:^|;)\s*frame-ancestors\s+\S/i.test(header(i,"content-security-policy"))||/^(deny|sameorigin)$/i.test(header(i,"x-frame-options")))),
 rule("security.mixed-resource","security","warning","No explicit HTTP resource references","Aucune ressource HTTP explicite","Use HTTPS resources and verify the browser network trace.","Utiliser HTTPS et vérifier les requêtes navigateur.",i=>count(i.nodes.filter(n=>["img","script","iframe","video","audio","source","embed"].includes(n.tag)&&present(n,"src")||n.tag==="link"&&rel(n,"stylesheet")),n=>/^http:/i.test(attr(n,n.tag==="link"?"href":"src").trim()))),
 rule("security.insecure-form","security","critical","No explicit HTTP form destination","Aucune destination HTTP de formulaire","Submit forms over HTTPS and verify runtime destinations.","Envoyer les formulaires en HTTPS et vérifier leur destination réelle.",i=>count(i.doc.all("form"),n=>/^http:/i.test(attr(n,"action").trim()))),
 rule("security.tls-expiry","security","warning","TLS certificate expiry","Expiration du certificat TLS","Collect certificate dates using an authorised TLS instrument.","Collecter les dates du certificat avec un instrument TLS autorisé.",unknown),
 rule("security.cookies","security","warning","Cookie security attributes","Attributs de sécurité des cookies","Inspect individual Set-Cookie fields and session context; never retain values.","Examiner les attributs des cookies sans conserver leurs valeurs.",unknown),
 rule("html.doctype","html","warning","HTML5 doctype present","Doctype HTML5 présent","Declare the HTML5 doctype.","Déclarer le doctype HTML5.",i=>test(/^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype\s+html\s*>/i.test(i.html))),
 rule("html.charset","html","warning","Character encoding declared","Encodage déclaré","Declare UTF-8 in the response or early document head.","Déclarer UTF-8 dans la réponse ou l'en-tête du document.",i=>test(/charset\s*=/i.test(header(i,"content-type"))||i.doc.all("meta").some(n=>!!attr(n,"charset").trim()))),
 rule("images.dimensions","images","warning","Image dimension attributes","Dimensions des images","Declare intrinsic dimensions or reserve space in CSS; verify layout.","Déclarer les dimensions ou réserver l'espace CSS puis vérifier le rendu.",i=>count(i.doc.all("img"),n=>!(/^[1-9]\d*$/.test(attr(n,"width"))&&/^[1-9]\d*$/.test(attr(n,"height"))))),
 rule("international.hreflang.format","international","warning","Valid declared hreflang targets","Cibles hreflang déclarées valides","Use valid language tags and absolute HTTP(S) alternate URLs.","Utiliser des langues valides et des URL alternatives HTTP(S) absolues.",i=>count(i.doc.all("link").filter(n=>rel(n,"alternate")&&present(n,"hreflang")),n=>{try{const u=new URL(attr(n,"href"));return !(attr(n,"hreflang").toLowerCase()==="x-default"||validLanguage(attr(n,"hreflang")))||!/^https?:$/.test(u.protocol)||!!u.username||!!u.password;}catch{return true;}})),
 rule("international.hreflang.conflicts","international","warning","Conflicting same-language targets","Cibles contradictoires pour une langue","Review one intended target per language.","Vérifier une cible par langue.",unknown),
 rule("international.hreflang.self","international","warning","Self-reference declared","Auto-référence déclarée","Include the current page in its alternate set.","Inclure la page dans ses variantes.",unknown),
 rule("international.hreflang.reciprocity","international","warning","Observed reciprocal alternate links","Liens alternatifs réciproques observés","Add reciprocal links on observed variants.","Ajouter les liens réciproques sur les variantes observées.",unknown),
 rule("international.hreflang.target-indexability","international","warning","No noindex on observed alternates","Absence de noindex sur les variantes observées","Review intended indexability of alternate pages.","Vérifier l’indexation souhaitée des variantes.",unknown),
 rule("international.hreflang.target-canonical","international","warning","Observed alternate targets self-canonical","Variantes observées auto-canoniques","Review canonical declarations on alternate pages.","Vérifier les déclarations canonical des variantes.",unknown),
 rule("international.hreflang.target-language","international","warning","Observed primary-language agreement","Cohérence de la langue principale observée","Check the actual page language; review region and script separately.","Vérifier la langue de page ; contrôler région et écriture séparément.",unknown),
 rule("rendering.mobile-parity","rendering","warning","Desktop/mobile parity","Parité ordinateur/mobile","Compare two isolated renders with recorded viewports.","Comparer deux rendus isolés avec leurs dimensions.",unknown),
 rule("rendering.dom-parity","rendering","warning","Raw/rendered DOM parity","Parité HTML/DOM rendu","Compare title, canonical, content and links in an isolated render.","Comparer titre, canonical, contenu et liens après rendu isolé.",unknown),
 rule("performance.local-cwv","performance","warning","Local browser performance","Performance navigateur locale","Run a local browser measurement; distinguish lab metrics from field data.","Mesurer localement et distinguer laboratoire et données terrain.",unknown)
];
export const technicalRules=()=>rules.map(({run: _run,...metadata})=>metadata);
export const unknownTechnicalFindings=():TechnicalFinding[]=>rules.map(r=>({id:r.id,status:"unknown"}));
/** No raw HTML, response headers, cookie values, URLs from resource attributes or secrets persisted. */
export function assessTechnicalPage(url:string,html:string,headers:Record<string,string>):TechnicalFinding[]{
 if(Buffer.byteLength(html)>1024*1024)return unknownTechnicalFindings();
 try{
  const doc=HtmlDoc.parse(html),nodes:HtmlNode[]=[],stack=[doc.root];
  while(stack.length){const n=stack.pop()!;if(n.tag!=="#text")nodes.push(n);if(nodes.length>10000)return unknownTechnicalFindings();for(const child of n.children)stack.push(child);}
  const normalized=Object.fromEntries(Object.entries(headers).map(([k,v])=>[k.toLowerCase(),v]));
  const input={url,html,headers:normalized,doc,nodes};
  return rules.map(r=>{try{return {id:r.id,...r.run(input)};}catch{return {id:r.id,status:"unknown"};}});
 }catch{return unknownTechnicalFindings();}
}
export function technicalCoverage(findings:TechnicalFinding[]){
 const counts={pass:0,fail:0,unknown:0,"not-applicable":0};
 for(const f of findings)counts[f.status]++;
 const applicable=counts.pass+counts.fail+counts.unknown,measured=counts.pass+counts.fail;
 return {counts,measured,applicable,coverage:applicable?Math.round(measured/applicable*100):null,health:measured?Math.round(counts.pass/measured*100):null};
}
