// Brings the contract from the backend, which is next to this repository unless TAVERNA_API_REPO says otherwise.
import { copyFile } from 'node:fs/promises';

const backend = process.env.TAVERNA_API_REPO ?? '../taverna-api';
await copyFile(`${backend}/docs/openapi.json`, 'contract/openapi.json');
console.log(`contract/openapi.json now matches ${backend}`);
