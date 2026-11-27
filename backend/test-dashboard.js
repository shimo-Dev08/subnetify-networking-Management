const dotenv = require('dotenv');
dotenv.config();

const mysql = require('mysql2/promise');

async function testDashboardAPI() {
    console.log('Testing Dashboard API...\n');
    
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    });
    
    try {
        // Test if tables exist
        const [tables] = await connection.query(`
            SELECT TABLE_NAME 
            FROM information_schema.TABLES 
            WHERE TABLE_SCHEMA = ? 
            AND TABLE_NAME IN ('subnet_history', 'conversion_history', 'calculator_history')
        `, [process.env.DB_NAME]);
        
        console.log('Tables found:', tables.map(t => t.TABLE_NAME));
        
        // Test query without 'tool' column
        const [testQuery] = await connection.query(`
            SELECT 
                'subnet' as type,
                'Subnet Calculator' as tool_name,
                ip_address,
                created_at
            FROM subnet_history 
            LIMIT 1
        `);
        
        console.log('\nTest query successful!');
        console.log('Result:', testQuery[0] || 'No data yet');
        
    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        await connection.end();
    }
}

testDashboardAPI();