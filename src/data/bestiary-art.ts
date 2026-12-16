// A lazy TypeScript entry lets Vite transform the JSON import in development,
// while keeping the JSON attribute Node needs for model tests out of dynamic browser imports.
import portraits from './bestiary-portraits.json' with { type: 'json' };
export default portraits;
