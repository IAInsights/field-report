import { createHandler } from './upload-handler.js';

Deno.serve(createHandler({ env: name => Deno.env.get(name) }));
