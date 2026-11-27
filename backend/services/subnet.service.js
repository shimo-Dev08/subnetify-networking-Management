/**
 * IPv4 Subnet Calculator Service
 */
class SubnetCalculator {
  /**
   * Calculate subnet details
   */
  static calculateIPv4(ipAddress, cidr) {
    try {
      // Validate IP
      if (!this.isValidIPv4(ipAddress)) {
        throw new Error('Invalid IPv4 address');
      }
      
      // Convert IP to integer
      const ipInt = this.ipToInt(ipAddress);
      
      // Calculate mask
      const maskInt = this.cidrToMask(cidr);
      const wildcardInt = ~maskInt >>> 0;
      
      // Calculate network
      const networkInt = ipInt & maskInt;
      const broadcastInt = networkInt | wildcardInt;
      
      // Calculate hosts
      const totalHosts = Math.pow(2, 32 - cidr);
      const usableHosts = totalHosts - 2;
      
      // Calculate first and last host
      const firstHostInt = networkInt + 1;
      const lastHostInt = broadcastInt - 1;
      
      // Get IP class
      const ipClass = this.getIPClass(ipInt);
      
      return {
        ip_address: ipAddress,
        cidr: cidr,
        subnet_mask: this.intToIp(maskInt),
        wildcard_mask: this.intToIp(wildcardInt),
        network_address: this.intToIp(networkInt),
        broadcast_address: this.intToIp(broadcastInt),
        first_host: totalHosts > 2 ? this.intToIp(firstHostInt) : 'N/A',
        last_host: totalHosts > 2 ? this.intToIp(lastHostInt) : 'N/A',
        total_hosts: totalHosts,
        usable_hosts: usableHosts > 0 ? usableHosts : 0,
        ip_class: ipClass,
        binary_ip: this.ipToBinary(ipAddress),
        binary_mask: this.intToBinary(maskInt, 32),
        cidr_notation: `${ipAddress}/${cidr}`,
        is_private: this.isPrivateIP(ipInt),
        ip_version: 'IPv4'
      };
    } catch (error) {
      throw error;
    }
  }
  
  /**
   * Calculate VLSM (Variable Length Subnet Mask)
   */
  static calculateVLSM(networkAddress, requirements) {
    const subnets = [];
    let currentNetwork = this.ipToInt(networkAddress);
    
    // Sort requirements by host count (descending)
    const sortedReqs = [...requirements].sort((a, b) => b.hosts - a.hosts);
    
    for (const req of sortedReqs) {
      // Calculate required CIDR
      const requiredHosts = req.hosts + 2; // + network and broadcast
      const cidr = 32 - Math.ceil(Math.log2(requiredHosts));
      const blockSize = Math.pow(2, 32 - cidr);
      
      // Calculate subnet details
      const subnetInt = currentNetwork;
      const broadcastInt = subnetInt + blockSize - 1;
      const maskInt = this.cidrToMask(cidr);
      
      subnets.push({
        name: req.name,
        required_hosts: req.hosts,
        cidr: cidr,
        subnet_mask: this.intToIp(maskInt),
        network_address: this.intToIp(subnetInt),
        broadcast_address: this.intToIp(broadcastInt),
        usable_hosts: blockSize - 2,
        block_size: blockSize
      });
      
      // Move to next subnet
      currentNetwork = broadcastInt + 1;
    }
    
    return subnets;
  }
  
  /**
   * Calculate supernet
   */
  static calculateSupernet(networks) {
    if (networks.length === 0) return null;
    
    // Find common prefix
    const ipInts = networks.map(net => this.ipToInt(net.ip));
    const minIp = Math.min(...ipInts);
    const maxIp = Math.max(...ipInts);
    
    // Calculate required CIDR
    const range = maxIp - minIp;
    const requiredSize = range + Math.pow(2, 32 - networks[0].cidr);
    const supernetCidr = 32 - Math.ceil(Math.log2(requiredSize));
    
    // Calculate supernet network
    const maskInt = this.cidrToMask(supernetCidr);
    const supernetInt = minIp & maskInt;
    
    return {
      network_address: this.intToIp(supernetInt),
      cidr: supernetCidr,
      subnet_mask: this.intToIp(maskInt),
      includes_networks: networks.length,
      total_hosts: Math.pow(2, 32 - supernetCidr)
    };
  }
  
  /**
   * Helper methods
   */
  static isValidIPv4(ip) {
    const pattern = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!pattern.test(ip)) return false;
    
    const parts = ip.split('.');
    return parts.every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  }
  
  static ipToInt(ip) {
    return ip.split('.').reduce((int, octet) => (int << 8) + parseInt(octet, 10), 0) >>> 0;
  }
  
  static intToIp(int) {
    return [
      (int >>> 24) & 255,
      (int >>> 16) & 255,
      (int >>> 8) & 255,
      int & 255
    ].join('.');
  }
  
  static cidrToMask(cidr) {
    return (~0 << (32 - cidr)) >>> 0;
  }
  
  static intToBinary(int, bits) {
    return int.toString(2).padStart(bits, '0').match(/.{1,4}/g).join(' ');
  }
  
  static ipToBinary(ip) {
    return ip.split('.').map(octet => 
      parseInt(octet, 10).toString(2).padStart(8, '0')
    ).join(' ');
  }
  
  static getIPClass(ipInt) {
    const firstOctet = (ipInt >>> 24) & 255;
    if (firstOctet < 128) return 'A';
    if (firstOctet < 192) return 'B';
    if (firstOctet < 224) return 'C';
    if (firstOctet < 240) return 'D (Multicast)';
    return 'E (Experimental)';
  }
  
  static isPrivateIP(ipInt) {
    const firstOctet = (ipInt >>> 24) & 255;
    const secondOctet = (ipInt >>> 16) & 255;
    
    // 10.0.0.0/8
    if (firstOctet === 10) return true;
    // 172.16.0.0/12
    if (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) return true;
    // 192.168.0.0/16
    if (firstOctet === 192 && secondOctet === 168) return true;
    // 127.0.0.0/8 (loopback)
    if (firstOctet === 127) return true;
    
    return false;
  }
}

module.exports = SubnetCalculator;