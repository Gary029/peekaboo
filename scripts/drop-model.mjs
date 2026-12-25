// The match data licence keeps the trained model inside this project. A website build leaves it out unless the organisers allow it: MODEL=on npm run build
import { rmSync } from 'node:fs';
if (process.env.MODEL !== 'on') { rmSync(new URL('../dist/model', import.meta.url), { recursive: true, force: true }); console.log('Built without the trained model. Boo uses the counts.'); }
