const pool = require('./db');

async function clearCalendar() {
    try {
        console.log('Clearing all events from the calendar...');

        // Delete all events
        const result = await pool.query('DELETE FROM events');
        console.log(`Successfully deleted ${result.rowCount} events`);

        // Delete all exceptions
        const exceptionResult = await pool.query('DELETE FROM event_exceptions');
        console.log(`Successfully deleted ${exceptionResult.rowCount} exceptions`);

        // Verify the calendar is empty
        const countResult = await pool.query('SELECT COUNT(*) FROM events');
        console.log(`Events remaining: ${countResult.rows[0].count}`);

        await pool.end();
        console.log('Calendar cleared successfully!');
    } catch (error) {
        console.error('Error clearing calendar:', error);
        process.exit(1);
    }
}

clearCalendar();
