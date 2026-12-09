/** Run only with the existing networkless renderer container and Chromium sandbox. */
import {chromium} from "playwright-core";
import {readSnapshotInput} from "../render/worker.js";
import {verifySnapshotEnvelope} from "../geo/proof/snapshot.js";
import {renderTechnicalSnapshot} from "./render-comparison.js";
async function main(){
 const envelope=await readSnapshotInput(process.stdin);await verifySnapshotEnvelope(envelope);
 const browser=await chromium.launch({headless:true,chromiumSandbox:true});
 try{process.stdout.write(JSON.stringify(await renderTechnicalSnapshot(envelope,browser))+"\n");}finally{await browser.close();}
}
if(process.argv[1]?.endsWith("render-worker.js"))main().catch(()=>{process.stderr.write("Technical offline render failed\n");process.exitCode=2;});
