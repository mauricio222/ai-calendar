const pool = require('./db');
const { RRule } = require('rrule');

const eventService = {
    async getEvents(start, end) {
        let query = `
      SELECT 
        e.event_id,
        e.title,
        e.description,
        e.location,
        e.start_time::text as start_time,
        e.end_time::text as end_time,
        e.all_day,
        e.status,
        e.created_at,
        e.updated_at,
        e.uid,
        rr.rrule 
      FROM events e 
      LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
    `;

        if (start && end) {
            query += ` WHERE e.start_time >= $1 AND e.start_time <= $2`;
        }

        const result = await pool.query(query, start && end ? [start, end] : []);
        const events = result.rows;

        const processedEvents = [];
        for (const event of events) {
            if (event.rrule) {
                // For recurring events, fetch instances to include exceptions
                const instancesResponse = await pool.query(`
          SELECT 
            e.event_id,
            e.title,
            e.description,
            e.location,
            e.start_time::text as start_time,
            e.end_time::text as end_time,
            e.all_day,
            e.status,
            e.created_at,
            e.updated_at,
            e.uid,
            rr.rrule 
          FROM events e 
          LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
          WHERE e.event_id = $1
        `, [event.event_id]);

                if (instancesResponse.rows.length > 0) {
                    const eventData = instancesResponse.rows[0];

                    // Generate instances from RRULE
                    const rruleStartDate = new Date(eventData.start_time.replace(' ', 'T'));
                    const rruleOptions = {
                        ...RRule.parseString(eventData.rrule),
                        dtstart: rruleStartDate
                    };
                    const rrule = new RRule(rruleOptions);

                    // Convert string dates to Date objects for RRule
                    let startDate, endDate;

                    if (start) {
                        startDate = new Date(start);
                    } else {
                        const startTimeStr = eventData.start_time;
                        const isoString = startTimeStr.replace(' ', 'T');
                        startDate = new Date(isoString);
                    }

                    endDate = new Date(end || '2100-01-01');

                    const instances = rrule.between(startDate, endDate, true);

                    // Get exceptions
                    const exceptionsResult = await pool.query(`
            SELECT * FROM event_exceptions WHERE original_event_id = $1
          `, [event.event_id]);

                    const exceptions = exceptionsResult.rows;

                    // Apply exceptions to instances
                    const finalInstances = instances.map(instance => {
                        const exception = exceptions.find(ex => {
                            // Convert both dates to ISO strings for comparison (handles timezone issues)
                            const exDate = new Date(ex.instance_start_time);
                            const instanceDate = new Date(instance);

                            // Compare dates by converting to UTC strings (ignoring milliseconds)
                            const exDateStr = exDate.toISOString().slice(0, 19);
                            const instanceDateStr = instanceDate.toISOString().slice(0, 19);

                            return exDateStr === instanceDateStr;
                        });

                        if (exception) {
                            if (exception.is_cancelled) {
                                return null;
                            }
                            return {
                                ...eventData,
                                title: exception.modified_title || eventData.title,
                                description: exception.modified_description || eventData.description,
                                location: exception.modified_location || eventData.location,
                                all_day: exception.modified_all_day !== null ? exception.modified_all_day : eventData.all_day,
                                start_time: exception.modified_start_time || instance,
                                end_time: exception.modified_end_time ||
                                    new Date(instance.getTime() + (new Date(eventData.end_time) - new Date(eventData.start_time))),
                                is_exception: true,
                                original_start_time: instance
                            };
                        }

                        return {
                            ...eventData,
                            start_time: instance,
                            end_time: new Date(instance.getTime() + (new Date(eventData.end_time) - new Date(eventData.start_time)))
                        };
                    }).filter(instance => instance !== null);

                    processedEvents.push(...finalInstances);
                }
            } else {
                processedEvents.push(event);
            }
        }

        return processedEvents;
    },

    async createEvent(eventData) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const { title, description, location, start_time, end_time, all_day, rrule } = eventData;

            const eventResult = await client.query(`
        INSERT INTO events (title, description, location, start_time, end_time, all_day)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `, [title, description, location, start_time, end_time, all_day]);

            const event = eventResult.rows[0];

            if (rrule) {
                await client.query(`
          INSERT INTO recurrence_rules (event_id, rrule)
          VALUES ($1, $2)
        `, [event.event_id, rrule]);
            }

            await client.query('COMMIT');
            return event;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    },

    async updateEvent(id, eventData) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const { title, description, location, start_time, end_time, all_day, rrule, updateType, instanceStartTime } = eventData;

            const eventResult = await client.query(`
        SELECT e.*, rr.rrule 
        FROM events e 
        LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
        WHERE e.event_id = $1
      `, [id]);

            if (eventResult.rows.length === 0) {
                throw new Error('Event not found');
            }

            const event = eventResult.rows[0];

            // Merge existing event data with update data
            const updatedTitle = title !== undefined ? title : event.title;
            const updatedDescription = description !== undefined ? description : event.description;
            const updatedLocation = location !== undefined ? location : event.location;
            const updatedStartTime = start_time !== undefined ? start_time : event.start_time;
            const updatedEndTime = end_time !== undefined ? end_time : event.end_time;
            const updatedAllDay = all_day !== undefined ? all_day : event.all_day;

            if (!event.rrule || updateType === 'all') {
                const updateResult = await client.query(`
          UPDATE events 
          SET title = $1, description = $2, location = $3, start_time = $4, end_time = $5, 
              all_day = $6, updated_at = NOW()
          WHERE event_id = $7
          RETURNING *
        `, [updatedTitle, updatedDescription, updatedLocation, updatedStartTime, updatedEndTime, updatedAllDay, id]);

                if (rrule) {
                    await client.query(`
            INSERT INTO recurrence_rules (event_id, rrule)
            VALUES ($1, $2)
            ON CONFLICT (event_id) DO UPDATE SET rrule = $2
          `, [id, rrule]);
                } else {
                    await client.query('DELETE FROM recurrence_rules WHERE event_id = $1', [id]);
                }

                await client.query('COMMIT');
                return updateResult.rows[0];
            } else if (updateType === 'single' && instanceStartTime) {
                await client.query(`
          INSERT INTO event_exceptions (
            original_event_id, 
            instance_start_time, 
            modified_start_time, 
            modified_end_time,
            modified_title,
            modified_description,
            modified_location,
            modified_all_day
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (original_event_id, instance_start_time) 
          DO UPDATE SET 
            modified_start_time = $3,
            modified_end_time = $4,
            modified_title = $5,
            modified_description = $6,
            modified_location = $7,
            modified_all_day = $8,
            is_cancelled = false
        `, [id, instanceStartTime, updatedStartTime, updatedEndTime, updatedTitle, updatedDescription, updatedLocation, updatedAllDay]);

                await client.query('COMMIT');

                return {
                    event_id: id,
                    title: updatedTitle,
                    description: updatedDescription,
                    location: updatedLocation,
                    start_time: updatedStartTime,
                    end_time: updatedEndTime,
                    all_day: updatedAllDay,
                    rrule: event.rrule,
                    is_exception: true,
                    original_start_time: instanceStartTime
                };
            } else {
                throw new Error('Invalid update type or missing instanceStartTime');
            }
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    },

    async deleteEvent(id, deleteData) {
        const client = await pool.connect();
        try {
            const { deleteType, instanceStartTime } = deleteData;

            console.log('Deleting event:', { id, deleteType, instanceStartTime });

            const eventResult = await client.query(`
        SELECT e.*, rr.rrule 
        FROM events e 
        LEFT JOIN recurrence_rules rr ON e.event_id = rr.event_id
        WHERE e.event_id = $1
      `, [id]);

            if (eventResult.rows.length === 0) {
                throw new Error('Event not found');
            }

            const event = eventResult.rows[0];
            console.log('Found event:', { event_id: event.event_id, has_rrule: !!event.rrule });

            if (!event.rrule) {
                console.log('Non-recurring event, deleting directly');
                await client.query('DELETE FROM events WHERE event_id = $1', [id]);
            } else {
                console.log('Recurring event, processing deleteType:', deleteType);
                switch (deleteType) {
                    case 'single':
                        if (!instanceStartTime) throw new Error('instanceStartTime required');
                        await client.query(`
              INSERT INTO event_exceptions (original_event_id, instance_start_time, is_cancelled)
              VALUES ($1, $2, true)
              ON CONFLICT (original_event_id, instance_start_time) 
              DO UPDATE SET is_cancelled = true
            `, [id, instanceStartTime]);
                        break;

                    case 'future':
                        if (!instanceStartTime) throw new Error('instanceStartTime required');
                        const rruleOptions = RRule.parseString(event.rrule);
                        rruleOptions.dtstart = new Date(event.start_time);
                        const rrule = new RRule(rruleOptions);

                        let startDate;
                        if (typeof instanceStartTime === 'string') {
                            startDate = new Date(instanceStartTime);
                        } else if (instanceStartTime instanceof Date) {
                            startDate = instanceStartTime;
                        } else {
                            startDate = new Date(instanceStartTime);
                        }

                        const futureInstances = rrule.between(startDate, new Date('2100-01-01'), true);

                        for (const instance of futureInstances) {
                            await client.query(`
                INSERT INTO event_exceptions (original_event_id, instance_start_time, is_cancelled)
                VALUES ($1, $2, true)
                ON CONFLICT (original_event_id, instance_start_time) 
                DO UPDATE SET is_cancelled = true
              `, [id, instance]);
                        }
                        break;

                    case 'all':
                        console.log('Deleting all events in the series for event_id:', id);
                        await client.query('DELETE FROM events WHERE event_id = $1', [id]);
                        console.log('Successfully deleted all events in the series');
                        break;

                    default:
                        throw new Error('Invalid deleteType');
                }
            }
            return { message: 'Event deleted successfully' };
        } catch (error) {
            throw error;
        } finally {
            client.release();
        }
    }
};

module.exports = eventService;
