const pool = require('./db');

async function clearDatabase() {
    try {
        await pool.query('TRUNCATE events CASCADE');
        console.log('Database cleared successfully');
    } catch (error) {
        console.error('Error clearing database:', error);
    } finally {
        await pool.end();
    }
}

clearDatabase();
