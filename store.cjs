const fs = require('node:fs/promises');
const path = require('node:path');

async function createStore() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query('CREATE TABLE IF NOT EXISTS workday_workspace (id integer PRIMARY KEY, revision bigint NOT NULL, data jsonb)');
    await pool.query('INSERT INTO workday_workspace (id, revision, data) VALUES (1, 0, NULL) ON CONFLICT (id) DO NOTHING');
    const read = async () => {
      const result = await pool.query('SELECT revision, data FROM workday_workspace WHERE id = 1');
      return { revision: Number(result.rows[0].revision), data: result.rows[0].data };
    };
    const write = async (revision, data) => {
      const result = await pool.query(
        'UPDATE workday_workspace SET revision = revision + 1, data = $2::jsonb WHERE id = 1 AND revision = $1 RETURNING revision',
        [revision, JSON.stringify(data)]
      );
      return result.rowCount ? { revision: Number(result.rows[0].revision) } : null;
    };
    return { read, write };
  }
  if (process.env.RENDER) throw new Error('PostgreSQL connection is required on Render.');
  const file = process.env.WORKDAY_DATA_FILE || path.join(__dirname, 'workspace-data.json');
  let state = { revision: 0, data: null };
  try { state = JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  let queue = Promise.resolve();
  return {
    read: async () => state,
    write: (revision, data) => {
      const operation = queue.then(async () => {
        if (revision !== state.revision) return null;
        const next = { revision: revision + 1, data };
        await fs.writeFile(file + '.tmp', JSON.stringify(next));
        await fs.rename(file + '.tmp', file);
        state = next;
        return { revision: next.revision };
      });
      queue = operation.catch(() => {});
      return operation;
    }
  };
}
module.exports = { createStore };
