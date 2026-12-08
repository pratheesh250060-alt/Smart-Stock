import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load backend/.env explicitly so the server works no matter which CWD it is started from.
dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });
// Also allow a CWD .env (e.g. repo-root) to fill any missing non-conflicting values.
dotenv.config({ quiet: true });
