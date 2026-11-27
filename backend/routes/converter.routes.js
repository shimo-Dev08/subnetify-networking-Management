const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth.middleware');
const db = require('../config/database');

// Convert between number systems
router.post('/convert', verifyToken, async (req, res) => {
    try {
        const { input, fromBase, toBase } = req.body;
        
        if (!input || !fromBase || !toBase) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }
        
        let decimalValue;
        
        // Convert from input base to decimal
        switch(fromBase) {
            case 'binary':
                decimalValue = parseInt(input, 2);
                break;
            case 'decimal':
                decimalValue = parseInt(input, 10);
                break;
            case 'hexadecimal':
                decimalValue = parseInt(input, 16);
                break;
            case 'octal':
                decimalValue = parseInt(input, 8);
                break;
            default:
                return res.status(400).json({ success: false, message: 'Invalid base' });
        }
        
        if (isNaN(decimalValue)) {
            return res.status(400).json({ success: false, message: 'Invalid input for selected base' });
        }
        
        // Convert from decimal to output base
        let outputValue;
        switch(toBase) {
            case 'binary':
                outputValue = decimalValue.toString(2);
                break;
            case 'decimal':
                outputValue = decimalValue.toString(10);
                break;
            case 'hexadecimal':
                outputValue = decimalValue.toString(16).toUpperCase();
                break;
            case 'octal':
                outputValue = decimalValue.toString(8);
                break;
            default:
                return res.status(400).json({ success: false, message: 'Invalid base' });
        }
        
        // Save to history
        await db.query(
            'INSERT INTO conversion_history (user_id, input_value, input_base, output_value, output_base) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, input, fromBase, outputValue, toBase]
        );
        
        res.json({
            success: true,
            result: {
                input,
                fromBase,
                output: outputValue,
                toBase,
                decimal: decimalValue,
                binary: decimalValue.toString(2),
                hex: decimalValue.toString(16).toUpperCase(),
                octal: decimalValue.toString(8)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Save conversion
router.post('/save', verifyToken, async (req, res) => {
    try {
        const { input, fromBase, output, toBase } = req.body;
        
        await db.query(
            'INSERT INTO conversion_history (user_id, input_value, input_base, output_value, output_base) VALUES (?, ?, ?, ?, ?)',
            [req.user.id, input, fromBase, output, toBase]
        );
        
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Get conversion history
router.get('/history', verifyToken, async (req, res) => {
    try {
        const [history] = await db.query(
            'SELECT id, input_value, input_base, output_value, output_base, created_at FROM conversion_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
            [req.user.id]
        );
        
        res.json({ success: true, history });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;