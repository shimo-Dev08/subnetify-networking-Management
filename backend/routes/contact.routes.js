const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');

// Contact form submission
router.post('/submit', async (req, res) => {
    try {
        const { name, email, subject, message } = req.body;
        
        if (!name || !email || !message) {
            return res.status(400).json({ success: false, message: 'Please fill in all required fields' });
        }
        
        // Configure email transporter
        const transporter = nodemailer.createTransport({
            host: process.env.EMAIL_HOST,
            port: process.env.EMAIL_PORT,
            secure: false,
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
        
        // Send email
        await transporter.sendMail({
            from: `"Subnetify Contact" <${process.env.EMAIL_USER}>`,
            to: 'support@subnetify.com',
            subject: `Contact Form: ${subject}`,
            html: `
                <h3>New Contact Form Submission</h3>
                <p><strong>Name:</strong> ${name}</p>
                <p><strong>Email:</strong> ${email}</p>
                <p><strong>Subject:</strong> ${subject}</p>
                <p><strong>Message:</strong></p>
                <p>${message}</p>
            `
        });
        
        // Send auto-reply to user
        await transporter.sendMail({
            from: `"Subnetify Support" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: 'We received your message',
            html: `
                <h3>Thank you for contacting Subnetify!</h3>
                <p>We have received your message and will get back to you within 24-48 hours.</p>
                <p>Best regards,<br>Subnetify Support Team</p>
            `
        });
        
        res.json({ success: true, message: 'Message sent successfully' });
    } catch (error) {
        console.error('Contact form error:', error);
        res.status(500).json({ success: false, message: 'Failed to send message' });
    }
});

module.exports = router;