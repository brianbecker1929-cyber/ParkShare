import {createRequire} from 'node:module';
import {build} from 'esbuild';

// Extracted App components need their real legal imports. These regression
// suites exercise the unchanged production path, with QA activation disabled.
const built=await build({
  stdin:{
    contents:`export {default as LegalAgreement,LegalAgreementText} from './src/components/LegalAgreement.jsx'; export {LEGAL_POLICY_PREVIEW,LEGAL_ACCEPTANCE_QA,LEGAL_DRAFT_VERSION,legalAgreementPath,legalAcceptancePayload,recordLegalAcceptance} from './src/lib/legalPolicy.js';`,
    resolveDir:new URL('../..',import.meta.url).pathname,
  },
  bundle:true,platform:'node',format:'cjs',packages:'external',write:false,
  define:{__PARKSHARE_LEGAL_QA__:'false',__PARKSHARE_LEGAL_ACCEPTANCE_QA__:'false'},
});
const compiled={exports:{}};
new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),compiled,compiled.exports);
export const legacyLegalFixture=compiled.exports;
