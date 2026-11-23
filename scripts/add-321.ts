import {readFileSync,writeFileSync} from 'node:fs';
import {mergeCatalogs,parseCatalog,flattenCatalog} from '../src/lib/catalog';
const initial=parseCatalog(JSON.parse(readFileSync('public/data/catalog.json','utf8'))),incoming=parseCatalog(JSON.parse(readFileSync('public/data/de-321.json','utf8').replace(/^\uFEFF/,'')));
const merged=mergeCatalogs(initial,incoming);
writeFileSync('public/data/catalog.json',JSON.stringify(merged,null,2)+'\n');
console.log(`Added exam 321: ${flattenCatalog(incoming).length} questions. Shared exam catalog: ${flattenCatalog(merged).length} questions.`);
