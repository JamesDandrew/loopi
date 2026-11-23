import {readFileSync,writeFileSync} from 'node:fs';
import {mergeCatalogs,parseCatalog} from '../src/lib/catalog';
const catalog=parseCatalog(JSON.parse(readFileSync('public/data/catalog.json','utf8'))),incoming=parseCatalog(JSON.parse(readFileSync('public/data/de-123.json','utf8')));
writeFileSync('public/data/catalog.json',JSON.stringify(mergeCatalogs(catalog,incoming),null,2)+'\n');
console.log('Added 123 kết môn: 80 questions in 2 sets.');
