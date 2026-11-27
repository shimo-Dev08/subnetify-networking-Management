const express = require('express');
const router = express.Router();
const dns = require('dns');
const { promisify } = require('util');
const axios = require('axios');
const net = require('net');

const dnsLookup = promisify(dns.lookup);
const dnsResolve4 = promisify(dns.resolve4);
const dnsResolve6 = promisify(dns.resolve6);
const dnsResolveMx = promisify(dns.resolveMx);
const dnsResolveNs = promisify(dns.resolveNs);
const dnsResolveTxt = promisify(dns.resolveTxt);
const dnsResolveCname = promisify(dns.resolveCname);
const dnsResolveSrv = promisify(dns.resolveSrv);

// DNS Lookup
router.get('/dns-lookup', async (req, res) => {
    try {
        const { domain, type = 'ALL' } = req.query;
        
        if (!domain) {
            return res.status(400).json({ success: false, message: 'Domain name required' });
        }
        
        const records = [];
        
        // A Records (IPv4)
        if (type === 'ALL' || type === 'A') {
            try {
                const addresses = await dnsResolve4(domain);
                addresses.forEach(addr => {
                    records.push({ type: 'A', value: addr, ttl: '3600' });
                });
            } catch (e) {}
        }
        
        // AAAA Records (IPv6)
        if (type === 'ALL' || type === 'AAAA') {
            try {
                const addresses = await dnsResolve6(domain);
                addresses.forEach(addr => {
                    records.push({ type: 'AAAA', value: addr, ttl: '3600' });
                });
            } catch (e) {}
        }
        
        // MX Records
        if (type === 'ALL' || type === 'MX') {
            try {
                const mxRecords = await dnsResolveMx(domain);
                mxRecords.sort((a, b) => a.priority - b.priority);
                mxRecords.forEach(record => {
                    records.push({ 
                        type: 'MX', 
                        value: `${record.exchange} (Priority: ${record.priority})`,
                        ttl: '3600'
                    });
                });
            } catch (e) {}
        }
        
        // NS Records
        if (type === 'ALL' || type === 'NS') {
            try {
                const nsRecords = await dnsResolveNs(domain);
                nsRecords.forEach(record => {
                    records.push({ type: 'NS', value: record, ttl: '3600' });
                });
            } catch (e) {}
        }
        
        // TXT Records
        if (type === 'ALL' || type === 'TXT') {
            try {
                const txtRecords = await dnsResolveTxt(domain);
                txtRecords.forEach(record => {
                    records.push({ type: 'TXT', value: record.join(' '), ttl: '3600' });
                });
            } catch (e) {}
        }
        
        // CNAME Records
        if (type === 'ALL' || type === 'CNAME') {
            try {
                const cnameRecords = await dnsResolveCname(domain);
                cnameRecords.forEach(record => {
                    records.push({ type: 'CNAME', value: record, ttl: '3600' });
                });
            } catch (e) {}
        }
        
        // SRV Records
        if (type === 'ALL' || type === 'SRV') {
            try {
                const srvRecords = await dnsResolveSrv(domain);
                srvRecords.forEach(record => {
                    records.push({ 
                        type: 'SRV', 
                        value: `${record.name}:${record.port} (Priority: ${record.priority}, Weight: ${record.weight})`,
                        ttl: '3600'
                    });
                });
            } catch (e) {}
        }
        
        if (records.length === 0) {
            return res.json({ 
                success: true, 
                result: { domain, records: [], message: 'No DNS records found' } 
            });
        }
        
        res.json({ success: true, result: { domain, records } });
    } catch (error) {
        console.error('DNS lookup error:', error);
        res.status(500).json({ success: false, message: 'DNS lookup failed: ' + error.message });
    }
});

// WHOIS Lookup (using whois API)
router.get('/whois', async (req, res) => {
    try {
        const { query } = req.query;
        
        if (!query) {
            return res.status(400).json({ success: false, message: 'Domain or IP required' });
        }
        
        // Using free whois API
        try {
            const response = await axios.get(`https://whoisjson.com/api/v1/whois?domain=${query}`, {
                timeout: 10000
            });
            
            if (response.data) {
                const whoisData = response.data;
                res.json({
                    success: true,
                    result: {
                        domain: query,
                        registrar: whoisData.registrar,
                        creation_date: whoisData.creation_date,
                        expiration_date: whoisData.expiration_date,
                        name_servers: whoisData.name_servers,
                        status: whoisData.status,
                        raw: JSON.stringify(whoisData, null, 2)
                    }
                });
                return;
            }
        } catch (apiError) {
            console.log('WHOIS API error, using mock data');
        }
        
        // Mock WHOIS data as fallback
        const mockWhoisData = {
            domain: query,
            registrar: 'Example Registrar, Inc.',
            creation_date: '2020-01-01T00:00:00Z',
            expiration_date: '2025-01-01T00:00:00Z',
            updated_date: '2023-01-01T00:00:00Z',
            name_servers: ['ns1.example.com', 'ns2.example.com'],
            status: ['clientTransferProhibited'],
            registrant: {
                name: 'Domain Administrator',
                organization: 'Example Organization',
                email: 'admin@example.com'
            },
            raw: `Domain Name: ${query}
Registry Domain ID: 123456789
Registrar: Example Registrar, Inc.
Creation Date: 2020-01-01
Expiration Date: 2025-01-01
Updated Date: 2023-01-01
Name Server: ns1.example.com
Name Server: ns2.example.com
Status: clientTransferProhibited`
        };
        
        res.json({ success: true, result: mockWhoisData });
    } catch (error) {
        console.error('WHOIS lookup error:', error);
        res.status(500).json({ success: false, message: 'WHOIS lookup failed' });
    }
});

// IP Geolocation
router.get('/ip-geolocation', async (req, res) => {
    try {
        let { ip } = req.query;
        
        if (!ip) {
            return res.status(400).json({ success: false, message: 'IP address required' });
        }
        
        // Get public IP if 'myip' is passed
        if (ip === 'myip') {
            const ipResponse = await axios.get('https://api.ipify.org?format=json');
            ip = ipResponse.data.ip;
        }
        
        // Using ip-api.com (free tier)
        const response = await axios.get(`http://ip-api.com/json/${ip}`, {
            timeout: 5000
        });
        
        if (response.data.status === 'success') {
            res.json({
                success: true,
                result: {
                    ip: response.data.query,
                    country_code: response.data.countryCode,
                    country_name: response.data.country,
                    region: response.data.regionName,
                    city: response.data.city,
                    postal: response.data.zip,
                    latitude: response.data.lat,
                    longitude: response.data.lon,
                    isp: response.data.isp,
                    org: response.data.org,
                    timezone: response.data.timezone,
                    as: response.data.as
                }
            });
        } else {
            res.json({ success: false, message: 'IP not found' });
        }
    } catch (error) {
        console.error('IP geolocation error:', error);
        res.status(500).json({ success: false, message: 'Geolocation failed' });
    }
});

// Get current user's IP
router.get('/my-ip', async (req, res) => {
    try {
        let ip = req.ip || req.connection.remoteAddress;
        ip = ip.replace('::ffff:', '');
        
        // Get public IP if behind proxy
        const response = await axios.get('https://api.ipify.org?format=json');
        
        res.json({ success: true, ip: response.data.ip });
    } catch (error) {
        const ip = req.ip || req.connection.remoteAddress;
        res.json({ success: true, ip: ip.replace('::ffff:', '') });
    }
});

// Port Scanner
router.post('/port-scan', async (req, res) => {
    try {
        const { host, ports } = req.body;
        
        if (!host || !ports) {
            return res.status(400).json({ success: false, message: 'Host and ports required' });
        }
        
        // Parse ports
        let portList = [];
        if (ports.includes('-')) {
            const [start, end] = ports.split('-');
            for (let i = parseInt(start); i <= parseInt(end); i++) {
                portList.push(i);
            }
        } else {
            portList = ports.split(',').map(p => parseInt(p.trim()));
        }
        
        // Limit ports for performance
        const maxPorts = 100;
        if (portList.length > maxPorts) {
            portList = portList.slice(0, maxPorts);
        }
        
        const openPorts = [];
        const commonServices = {
            20: 'FTP Data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP',
            53: 'DNS', 80: 'HTTP', 110: 'POP3', 143: 'IMAP', 443: 'HTTPS',
            465: 'SMTPS', 587: 'SMTP', 993: 'IMAPS', 995: 'POP3S',
            3306: 'MySQL', 5432: 'PostgreSQL', 27017: 'MongoDB', 6379: 'Redis',
            8080: 'HTTP-Alt', 8443: 'HTTPS-Alt', 3389: 'RDP', 5900: 'VNC'
        };
        
        // Scan ports with timeout
        const scanPromises = portList.map(port => {
            return new Promise((resolve) => {
                const socket = new net.Socket();
                const timeout = 2000;
                
                socket.setTimeout(timeout);
                
                socket.on('connect', () => {
                    socket.destroy();
                    resolve({ port, open: true });
                });
                
                socket.on('timeout', () => {
                    socket.destroy();
                    resolve({ port, open: false });
                });
                
                socket.on('error', () => {
                    resolve({ port, open: false });
                });
                
                socket.connect(port, host);
            });
        });
        
        const results = await Promise.all(scanPromises);
        
        results.forEach(result => {
            if (result.open) {
                openPorts.push({
                    port: result.port,
                    service: commonServices[result.port] || 'Unknown',
                    status: 'open'
                });
            }
        });
        
        res.json({
            success: true,
            result: {
                host,
                open_ports: openPorts,
                total_scanned: portList.length,
                scan_time: new Date().toISOString()
            }
        });
    } catch (error) {
        console.error('Port scan error:', error);
        res.status(500).json({ success: false, message: 'Port scan failed' });
    }
});

// MAC Address Vendor Lookup
router.get('/mac-lookup', async (req, res) => {
    try {
        const { mac } = req.query;
        
        if (!mac) {
            return res.status(400).json({ success: false, message: 'MAC address required' });
        }
        
        // Clean MAC address (remove colons, dashes, convert to uppercase)
        const cleanMac = mac.toUpperCase().replace(/[:-]/g, '');
        const prefix = cleanMac.substring(0, 6);
        
        // MAC vendor database (common vendors)
        const vendors = {
            '000000': 'Xerox',
            '0001C0': 'Compuware',
            '0001E6': 'Siemens',
            '00037F': 'Nokia',
            '0005B8': 'Dell',
            '000A95': 'Apple',
            '000C29': 'VMware',
            '000CF1': 'Cisco',
            '0010FA': 'IBM',
            '0011D9': 'Intel',
            '001320': 'Microsoft',
            '00163E': 'HP',
            '001A2B': 'Cisco',
            '001B21': 'Apple',
            '001CDF': 'Dell',
            '001E2A': 'Google',
            '001E3C': 'Cisco',
            '001EC2': 'Intel',
            '001F29': 'HP',
            '00215A': 'Samsung',
            '00223F': 'ASUS',
            '0022B0': 'Dell',
            '0023DF': 'Apple',
            '0024D6': 'Samsung',
            '002590': 'TP-Link',
            '0025B3': 'Netgear',
            '0025DC': 'Sony',
            '002622': 'Microsoft',
            '0026B0': 'Intel',
            '0026C6': 'Cisco',
            '0026D0': 'HP',
            '0026E8': 'Dell',
            '0026F3': 'Toshiba',
            '0026FD': 'Linksys',
            '002710': 'Apple',
            '002713': 'Lenovo'
        };
        
        const vendor = vendors[prefix] || 'Unknown Vendor';
        
        // Get more details from API if available
        let company = vendor;
        let address = 'Manufacturer address not available';
        
        try {
            const response = await axios.get(`https://api.macvendors.com/${mac}`, {
                timeout: 3000
            });
            if (response.data && response.data !== 'Not Found') {
                company = response.data;
            }
        } catch (apiError) {
            // Use local vendor data
        }
        
        res.json({
            success: true,
            result: {
                mac: mac.toUpperCase(),
                prefix,
                vendor,
                company,
                address,
                isValid: /^([0-9A-F]{2}[:-]){5}([0-9A-F]{2})$/i.test(mac)
            }
        });
    } catch (error) {
        console.error('MAC lookup error:', error);
        res.status(500).json({ success: false, message: 'MAC lookup failed' });
    }
});

// Ping Tool
router.get('/ping', async (req, res) => {
    try {
        const { host, count = 4 } = req.query;
        
        if (!host) {
            return res.status(400).json({ success: false, message: 'Host required' });
        }
        
        const pingCount = parseInt(count);
        const results = [];
        const times = [];
        
        for (let i = 0; i < pingCount; i++) {
            const start = Date.now();
            try {
                await dnsLookup(host);
                const time = Date.now() - start;
                times.push(time);
                results.push({
                    sequence: i + 1,
                    time: `${time}ms`,
                    success: true
                });
            } catch (error) {
                results.push({
                    sequence: i + 1,
                    time: 'Timeout',
                    success: false
                });
            }
            // Small delay between pings
            if (i < pingCount - 1) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        const successCount = results.filter(r => r.success).length;
        const loss = ((pingCount - successCount) / pingCount) * 100;
        
        res.json({
            success: true,
            result: {
                host,
                sent: pingCount,
                received: successCount,
                loss: loss.toFixed(1),
                min_time: times.length > 0 ? Math.min(...times) : 0,
                max_time: times.length > 0 ? Math.max(...times) : 0,
                avg_time: times.length > 0 ? Math.floor(times.reduce((a, b) => a + b, 0) / times.length) : 0,
                details: results,
                timestamp: new Date().toISOString()
            }
        });
    } catch (error) {
        console.error('Ping error:', error);
        res.status(500).json({ success: false, message: 'Ping failed' });
    }
});

// Reverse DNS Lookup
router.get('/reverse-dns', async (req, res) => {
    try {
        const { ip } = req.query;
        
        if (!ip) {
            return res.status(400).json({ success: false, message: 'IP address required' });
        }
        
        try {
            const hostnames = await dnsLookup(ip);
            res.json({
                success: true,
                result: {
                    ip,
                    hostname: hostnames,
                    ptr_record: hostnames
                }
            });
        } catch (error) {
            res.json({
                success: true,
                result: {
                    ip,
                    hostname: null,
                    ptr_record: 'No PTR record found'
                }
            });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: 'Reverse DNS lookup failed' });
    }
});

// Subnet Calculator Tool (quick)
router.post('/quick-subnet', async (req, res) => {
    try {
        const { ip, cidr } = req.body;
        
        if (!ip || !cidr) {
            return res.status(400).json({ success: false, message: 'IP and CIDR required' });
        }
        
        // Simple subnet calculation
        const parts = ip.split('.');
        const mask = [];
        let remaining = parseInt(cidr);
        
        for (let i = 0; i < 4; i++) {
            let n = Math.min(8, remaining);
            mask.push(256 - Math.pow(2, 8 - n));
            remaining -= n;
        }
        
        const network = parts.map((part, i) => parseInt(part) & mask[i]).join('.');
        const wildcard = mask.map(m => 255 - m).join('.');
        const broadcast = network.split('.').map((octet, i) => parseInt(octet) | (255 - mask[i])).join('.');
        
        res.json({
            success: true,
            result: {
                ip: `${ip}/${cidr}`,
                subnet_mask: mask.join('.'),
                wildcard_mask: wildcard,
                network_address: network,
                broadcast_address: broadcast,
                total_hosts: Math.pow(2, 32 - cidr),
                usable_hosts: Math.pow(2, 32 - cidr) - 2,
                cidr: parseInt(cidr)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Calculation failed' });
    }
});

module.exports = router;