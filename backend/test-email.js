require('dotenv').config();
const { sendPasswordResetEmail } = require('./utils/email');

async function test() {
    console.log('Testing email configuration...');
    console.log('NODE_ENV:', process.env.NODE_ENV);
    console.log('DEV_AUTO_VERIFY:', process.env.DEV_AUTO_VERIFY);
    console.log('DEV_SHOW_EMAIL_LINKS:', process.env.DEV_SHOW_EMAIL_LINKS);
    
    await sendPasswordResetEmail('test@example.com', 'test-token-123');
    console.log('Test complete - check console for links');
}

test();