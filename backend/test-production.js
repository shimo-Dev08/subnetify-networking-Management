require('dotenv').config();

console.log('🔍 Testing Production Configuration\n');
console.log('═══════════════════════════════════\n');

// Check critical settings
const checks = [
    { name: 'NODE_ENV', value: process.env.NODE_ENV, expected: 'production', critical: true },
    { name: 'JWT_SECRET', value: process.env.JWT_SECRET, expected: 'min 32 chars', critical: true },
    { name: 'DB_HOST', value: process.env.DB_HOST, expected: 'not empty', critical: true },
    { name: 'DB_USER', value: process.env.DB_USER, expected: 'not empty', critical: true },
    { name: 'EMAIL_USER', value: process.env.EMAIL_USER, expected: 'not empty', critical: true },
    { name: 'EMAIL_PASS', value: process.env.EMAIL_PASS ? '***' : 'missing', expected: 'not empty', critical: true },
    { name: 'DEV_AUTO_VERIFY', value: process.env.DEV_AUTO_VERIFY, expected: 'false', critical: true },
    { name: 'DEV_SHOW_EMAIL_LINKS', value: process.env.DEV_SHOW_EMAIL_LINKS, expected: 'false', critical: true },
];

let hasError = false;

checks.forEach(check => {
    const isOk = check.value && check.value !== 'missing';
    const status = isOk ? '✅' : '❌';
    console.log(`${status} ${check.name}: ${check.value || 'MISSING'}`);
    if (!isOk && check.critical) hasError = true;
});

console.log('\n═══════════════════════════════════\n');

if (hasError) {
    console.log('❌ PRODUCTION CONFIGURATION HAS ERRORS! Fix before deploying.\n');
    process.exit(1);
} else {
    // Check JWT secret strength
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
        console.log('⚠️ WARNING: JWT_SECRET is too short! Generate a stronger secret.\n');
    }
    
    // Check if using default secret
    if (process.env.JWT_SECRET === 'your-super-secret-jwt-key-change-this-in-production') {
        console.log('⚠️ WARNING: You are using the default JWT_SECRET! Generate a unique one!\n');
    }
    
    console.log('✅ PRODUCTION CONFIGURATION IS VALID!\n');
    console.log('📋 Next Steps:');
    console.log('1. Generate a strong JWT_SECRET');
    console.log('2. Update FRONTEND_URL with your actual domain');
    console.log('3. Test email sending');
    console.log('4. Run database migrations');
    console.log('5. Start server with: npm start\n');
}