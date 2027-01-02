// Supabase validates the current registered user; guest capabilities do not
// authorize this account endpoint. Guest consent is stored by its creation RPC.
import {supabaseAdmin,requireUser} from './_lib.js';
import {createLegalAcceptanceHandler} from './_legal-acceptance.js';

export default createLegalAcceptanceHandler({db:supabaseAdmin,requireUser});
