/**
 * Imported FIRST by tests that need a clean database: points ECOM_DATA_DIR at a throwaway
 * directory so a test run can never read or pollute the real store.json.
 * (ESM evaluates imported modules in order, so this runs before server/index.js loads.)
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecom-test-'));
process.env.ECOM_DATA_DIR = dir;
if (!process.env.OWNER_PASSWORD) process.env.OWNER_PASSWORD = 'Muhammd 3610';

export default dir;
