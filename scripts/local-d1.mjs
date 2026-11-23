import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function localDatabase(filename=':memory:'){
  const sqlite=new DatabaseSync(filename);sqlite.exec('PRAGMA foreign_keys=ON;');
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE name='users'").get())sqlite.exec(readFileSync('drizzle/0000_accounts.sql','utf8'));
  const wrap=(sql,args=[])=>({
    bind(...values){return wrap(sql,values)},
    async first(){return sqlite.prepare(sql).get(...args)??null},
    async run(){const result=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(result.changes)}}},
  });
  return {sqlite,prepare:wrap,async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const result=[];for(const statement of statements)result.push(await statement.run());sqlite.exec('COMMIT');return result}catch(error){sqlite.exec('ROLLBACK');throw error}}};
}
