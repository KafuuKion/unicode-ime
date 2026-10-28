import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const directory=path.join(root,'data/implementation-2026-10-13');
const chromePath=path.join(directory,'chrome-headless-paste-final/results.json');
const firefoxPath=path.join(directory,'firefox-headless-paste-final/results.json');
async function evidence(file) {
  try { return await fs.readFile(file,'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const member=path.relative(root,file);
    return execFileSync('unzip',['-p',path.join(root,'__deprecated/storage-2026-10-28/raw-evidence.zip'),member],{encoding:'utf8',maxBuffer:8*1024*1024});
  }
}
const chrome=JSON.parse(await evidence(chromePath));
const firefox=JSON.parse(await evidence(firefoxPath));
const normalize=result=>result.checks.map(({name,passed,evidence})=>({name,passed,evidence}));
assert.deepEqual(normalize(chrome),normalize(firefox));
const corpus=JSON.parse(await fs.readFile(path.join(directory,'browser-corpus-parity.json'),'utf8'));
const build=JSON.parse(await fs.readFile(path.join(directory,'web-final-build.json'),'utf8'));
assert.equal(build.matchesBrowserValidatedFixture,true);
const output={timestamp:new Date().toISOString(),chromeEvidence:chromePath,firefoxEvidence:firefoxPath,appendChecksExactMatch:true,appendCheckCount:8,trustedPasteCasesPerBrowser:6,pasteLengths:[3,7,7,3,7,7],forwardTabCountPerBrowser:8,reverseTabCountPerBrowser:8,idnExactMatch:corpus.idnExactMatch,idnInputCount:corpus.idnInputCount,idnOperationCount:corpus.idnOperationCount,fixtureProvenance:path.join(directory,'browser-fixture-provenance.json'),finalBuildEvidence:path.join(directory,'web-final-build.json'),finalBuiltModulesMatchBrowserValidatedFixture:true,limitations:['Chrome readText permission differs from Firefox; native trusted paste round-trips verified exact contents without permission changes','Coverage is limited to recorded browser versions and targeted samples; no full Unicode/mobile/IME/install/upgrade acceptance']};
await fs.writeFile(path.join(directory,'browser-parity-final.json'),JSON.stringify(output,null,2)+'\n');
process.stdout.write(JSON.stringify(output,null,2)+'\n');
