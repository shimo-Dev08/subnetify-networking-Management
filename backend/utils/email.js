const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
    if (transporter) return transporter;
    
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.warn('⚠️ Email not configured. Email features will be disabled.');
        return null;
    }
    
    try {
        transporter = nodemailer.createTransport({
            host: process.env.EMAIL_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.EMAIL_PORT) || 587,
            secure: false,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            },
            tls: {
                rejectUnauthorized: false
            },
            connectionTimeout: 5000,
            greetingTimeout: 5000,
            socketTimeout: 5000
        });
        
        return transporter;
    } catch (error) {
        console.error('Failed to create email transporter:', error);
        return null;
    }
}

// Send password reset email with username
async function sendPasswordResetEmail(email, token, username = 'User') {
    const transporter = getTransporter();
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5000'}/reset-password?token=${token}`;
    
    // Development mode - just log the link
    if (process.env.NODE_ENV === 'development' && process.env.DEV_SHOW_EMAIL_LINKS === 'true') {
        console.log('\n📧 ========== PASSWORD RESET EMAIL ==========');
        console.log(`To: ${email}`);
        console.log(`User: ${username}`);
        console.log(`Reset Link: ${resetUrl}`);
        console.log('=============================================\n');
        
        if (process.env.DEV_AUTO_VERIFY === 'true') {
            return { success: true, message: 'Development mode - email not sent' };
        }
    }
    
    if (!transporter) {
        console.log(`[DEV MODE] Password reset email would be sent to ${email}`);
        console.log(`Reset link: ${resetUrl}`);
        return { success: true };
    }
    
    const mailOptions = {
        from: `"Subnetify" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Reset Your Password - Subnetify',
        html: `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { text-align: center; padding: 30px; background: linear-gradient(135deg, #00d4ff, #7c4dff); color: white; border-radius: 10px 10px 0 0; }
                    .content { padding: 30px; background: #f9f9f9; border-radius: 0 0 10px 10px; }
                    .button { display: inline-block; padding: 12px 30px; background: #00d4ff; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                    .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 5px; margin: 20px 0; }
                    .footer { text-align: center; padding: 20px; font-size: 12px; color: #666; }
                    .reset-link { word-break: break-all; background: #e9ecef; padding: 10px; border-radius: 5px; font-family: monospace; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>Subnetify</h1>
                        <p>Password Reset Request</p>
                    </div>
                    <div class="content">
                        <h2>Hello ${username},</h2>
                        <p>We received a request to reset your password. Click the button below to create a new password.</p>
                        <div style="text-align: center;">
                            <a href="${resetUrl}" class="button">Reset Password</a>
                        </div>
                        <p>Or copy and paste this link into your browser:</p>
                        <div class="reset-link">${resetUrl}</div>
                        <div class="warning">
                            <strong>⚠️ Security Notice:</strong>
                            <p>This link will expire in 1 hour. If you didn't request a password reset, please ignore this email and your password will remain unchanged.</p>
                        </div>
                        <hr>
                        <p style="font-size: 12px; color: #999;">For security reasons, never share this email with anyone.</p>
                    </div>
                    <div class="footer">
                        <p>&copy; 2024 Subnetify. All rights reserved.</p>
                        <p>Your Networking Toolkit</p>
                    </div>
                </div>
            </body>
            </html>
        `
    };
    
    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Password reset email sent to ${email}`);
        return { success: true };
    } catch (error) {
        console.error('Error sending password reset email:', error);
        throw error;
    }
}

// Send verification email
async function sendVerificationEmail(email, token, username = 'User') {
    const transporter = getTransporter();
    const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:5000'}/verify-email?token=${token}`;
    
    if (process.env.NODE_ENV === 'development' && process.env.DEV_SHOW_EMAIL_LINKS === 'true') {
        console.log('\n📧 ========== EMAIL VERIFICATION ==========');
        console.log(`To: ${email}`);
        console.log(`User: ${username}`);
        console.log(`Verify Link: ${verificationUrl}`);
        console.log('===========================================\n');
        
        if (process.env.DEV_AUTO_VERIFY === 'true') {
            return { success: true };
        }
    }
    
    if (!transporter) {
        console.log(`[DEV MODE] Verification email would be sent to ${email}`);
        console.log(`Verify link: ${verificationUrl}`);
        return { success: true };
    }
    
    const mailOptions = {
        from: `"Subnetify" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: 'Verify Your Email - Subnetify',
        html: `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: 'Segoe UI', Arial, sans-serif; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { text-align: center; padding: 30px; background: linear-gradient(135deg, #00d4ff, #7c4dff); color: white; border-radius: 10px 10px 0 0; }
                    .content { padding: 30px; background: #f9f9f9; border-radius: 0 0 10px 10px; }
                    .button { display: inline-block; padding: 12px 30px; background: #00d4ff; color: white; text-decoration: none; border-radius: 5px; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header"><h1>Subnetify</h1><p>Email Verification</p></div>
                    <div class="content">
                        <h2>Welcome ${username}!</h2>
                        <p>Please verify your email address to start using Subnetify.</p>
                        <div style="text-align: center;"><a href="${verificationUrl}" class="button">Verify Email</a></div>
                        <p>Link: ${verificationUrl}</p>
                        <p>This link expires in 24 hours.</p>
                    </div>
                </div>
            </body>
            </html>
        `
    };
    
    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Verification email sent to ${email}`);
        return { success: true };
    } catch (error) {
        console.error('Error sending verification email:', error);
        throw error;
    }
}

module.exports = {
    sendVerificationEmail,
    sendPasswordResetEmail
};