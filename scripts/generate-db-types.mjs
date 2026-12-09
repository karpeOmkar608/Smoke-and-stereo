import { writeFile } from 'node:fs/promises';
import { openCommerceTestDatabase } from './commerce-test-database.mjs';

const { db } = await openCommerceTestDatabase();
const key = (value) => JSON.stringify(value);
const numeric = new Set(['int2', 'int4', 'int8', 'numeric', 'float4', 'float8']);
function scalar(type) {
  if (type.startsWith('_')) return scalar(type.slice(1)) + '[]';
  if (numeric.has(type)) return 'number';
  if (['json', 'jsonb'].includes(type)) return 'Json';
  if (type === 'bool') return 'boolean';
  if (type === 'void') return 'undefined';
  return 'string';
}
const lines = [
  '// Generated from supabase/migrations by npm run types:db.',
  'export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };',
  '',
  'export type Database = {',
  '  public: {',
  '    Tables: {',
];
try {
  const columns = (
    await db.query(`
    select table_name,column_name,udt_name,is_nullable,column_default,is_identity,is_generated
    from information_schema.columns where table_schema='public' order by table_name,ordinal_position
  `)
  ).rows;
  const relations = (
    await db.query(`
    select c.conname as foreign_key,co.relname as table_name,re.relname as referenced_table,
      array_agg(src.attname order by keys.position) as source_columns,
      array_agg(dst.attname order by keys.position) as target_columns,
      exists(select 1 from pg_constraint uniq where uniq.conrelid=c.conrelid and uniq.contype in ('u','p') and uniq.conkey=c.conkey) as is_one_to_one
    from pg_constraint c
    join pg_class co on co.oid=c.conrelid
    join pg_class re on re.oid=c.confrelid
    join pg_namespace ns on ns.oid=co.relnamespace
    join pg_namespace nt on nt.oid=re.relnamespace
    cross join lateral unnest(c.conkey,c.confkey) with ordinality keys(src,dst,position)
    join pg_attribute src on src.attrelid=c.conrelid and src.attnum=keys.src
    join pg_attribute dst on dst.attrelid=c.confrelid and dst.attnum=keys.dst
    where c.contype='f' and ns.nspname='public' and nt.nspname='public'
    group by c.oid,c.conname,co.relname,re.relname order by co.relname,c.conname
  `)
  ).rows;
  for (const table of [...new Set(columns.map((row) => row.table_name))]) {
    const fields = columns.filter((row) => row.table_name === table);
    lines.push('      ' + key(table) + ': {');
    for (const shape of ['Row', 'Insert', 'Update']) {
      lines.push('        ' + shape + ': {');
      for (const field of fields) {
        const nullable = field.is_nullable === 'YES';
        const generated = field.is_identity === 'YES' || field.is_generated !== 'NEVER';
        const optional =
          shape === 'Update' ||
          (shape === 'Insert' && (nullable || field.column_default !== null || generated));
        const value =
          shape !== 'Row' && generated
            ? 'never'
            : scalar(field.udt_name) + (nullable ? ' | null' : '');
        lines.push('          ' + key(field.column_name) + (optional ? '?: ' : ': ') + value + ';');
      }
      lines.push('        };');
    }
    lines.push('        Relationships: [');
    for (const relation of relations.filter((row) => row.table_name === table)) {
      const { foreign_key, source_columns, target_columns, referenced_table, is_one_to_one } =
        relation;
      lines.push(
        '          { foreignKeyName: ' +
          key(foreign_key) +
          '; columns: ' +
          JSON.stringify(source_columns) +
          '; isOneToOne: ' +
          is_one_to_one +
          '; referencedRelation: ' +
          key(referenced_table) +
          '; referencedColumns: ' +
          JSON.stringify(target_columns) +
          ' },',
      );
    }
    lines.push('        ];', '      };');
  }
  lines.push('    };', '    Views: Record<never, never>;', '    Functions: {');
  const functions = (
    await db.query(`
    select p.proname,p.pronargs,p.pronargdefaults,u.ordinality,p.proargnames[u.ordinality] argument,
      a.typname argument_type,r.typname return_type
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_type r on r.oid=p.prorettype
    left join lateral unnest(p.proargtypes::oid[]) with ordinality u(type,ordinality) on true
    left join pg_type a on u.type=a.oid
    where n.nspname='public' and (p.proname like 'store_%' or p.proname='published_catalogue')
    order by p.proname,u.ordinality
  `)
  ).rows;
  for (const name of [...new Set(functions.map((row) => row.proname))]) {
    const args = functions.filter((row) => row.proname === name);
    const attributes = args
      .filter((row) => row.argument)
      .map(
        (row) =>
          key(row.argument) +
          (Number(row.ordinality) > row.pronargs - row.pronargdefaults ? '?: ' : ': ') +
          scalar(row.argument_type),
      );
    const signature = attributes.length
      ? '{ ' + attributes.join('; ') + ' }'
      : 'Record<never, never>';
    lines.push(
      '      ' +
        key(name) +
        ': { Args: ' +
        signature +
        '; Returns: ' +
        scalar(args[0].return_type) +
        ' };',
    );
  }
  lines.push(
    '    };',
    '    Enums: Record<never, never>;',
    '    CompositeTypes: Record<never, never>;',
    '  };',
    '};',
    '',
  );
  await writeFile(new URL('../src/types/database.ts', import.meta.url), lines.join('\n'));
} finally {
  await db.close();
}
