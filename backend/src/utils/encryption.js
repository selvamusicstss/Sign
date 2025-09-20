import crypto from 'crypto';
import forge from 'node-forge';
import { logger } from './logger.js';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const TAG_LENGTH = 16; // 128 bits

// Generate encryption key from environment variable or create new one
const getEncryptionKey = () => {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    throw new Error('ENCRYPTION_KEY environment variable is required');
  }
  
  if (key.length !== KEY_LENGTH * 2) { // Hex string should be 64 characters
    throw new Error(`ENCRYPTION_KEY must be ${KEY_LENGTH * 2} characters long (hex encoded)`);
  }
  
  return Buffer.from(key, 'hex');
};

// Generate a random encryption key (for setup)
export const generateEncryptionKey = () => {
  return crypto.randomBytes(KEY_LENGTH).toString('hex');
};

// Encrypt data
export const encrypt = (text) => {
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipher(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag();
    
    // Combine iv, tag, and encrypted data
    const result = iv.toString('hex') + ':' + tag.toString('hex') + ':' + encrypted;
    return result;
  } catch (error) {
    logger.error('Encryption error:', error);
    throw new Error('Failed to encrypt data');
  }
};

// Decrypt data
export const decrypt = (encryptedData) => {
  try {
    const key = getEncryptionKey();
    const parts = encryptedData.split(':');
    
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipher(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('Decryption error:', error);
    throw new Error('Failed to decrypt data');
  }
};

// Hash data (for checksums)
export const hash = (data, algorithm = 'sha256') => {
  return crypto.createHash(algorithm).update(data).digest('hex');
};

// Generate secure random string
export const generateSecureRandom = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

// RSA key pair generation for digital signatures
export const generateRSAKeyPair = () => {
  try {
    const keypair = forge.pki.rsa.generateKeyPair({ bits: 2048 });
    
    const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);
    const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
    
    return {
      privateKey: privateKeyPem,
      publicKey: publicKeyPem
    };
  } catch (error) {
    logger.error('RSA key generation error:', error);
    throw new Error('Failed to generate RSA key pair');
  }
};

// Sign data with RSA private key
export const signWithRSA = (data, privateKeyPem) => {
  try {
    const privateKey = forge.pki.privateKeyFromPem(privateKeyPem);
    const md = forge.md.sha256.create();
    md.update(data, 'utf8');
    
    const signature = privateKey.sign(md);
    return forge.util.encode64(signature);
  } catch (error) {
    logger.error('RSA signing error:', error);
    throw new Error('Failed to sign data with RSA');
  }
};

// Verify RSA signature
export const verifyRSASignature = (data, signature, publicKeyPem) => {
  try {
    const publicKey = forge.pki.publicKeyFromPem(publicKeyPem);
    const md = forge.md.sha256.create();
    md.update(data, 'utf8');
    
    const decodedSignature = forge.util.decode64(signature);
    return publicKey.verify(md.digest().bytes(), decodedSignature);
  } catch (error) {
    logger.error('RSA verification error:', error);
    return false;
  }
};

// ECDSA key pair generation
export const generateECDSAKeyPair = () => {
  try {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'secp256k1',
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    
    return { privateKey, publicKey };
  } catch (error) {
    logger.error('ECDSA key generation error:', error);
    throw new Error('Failed to generate ECDSA key pair');
  }
};

// Sign data with ECDSA private key
export const signWithECDSA = (data, privateKeyPem) => {
  try {
    const sign = crypto.createSign('SHA256');
    sign.update(data);
    sign.end();
    
    const signature = sign.sign(privateKeyPem, 'base64');
    return signature;
  } catch (error) {
    logger.error('ECDSA signing error:', error);
    throw new Error('Failed to sign data with ECDSA');
  }
};

// Verify ECDSA signature
export const verifyECDSASignature = (data, signature, publicKeyPem) => {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    verify.end();
    
    return verify.verify(publicKeyPem, signature, 'base64');
  } catch (error) {
    logger.error('ECDSA verification error:', error);
    return false;
  }
};

// Generate certificate for advanced signatures
export const generateSelfSignedCertificate = (keyPair, subject) => {
  try {
    const cert = forge.pki.createCertificate();
    cert.publicKey = keyPair.publicKey;
    cert.serialNumber = '01';
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1);
    
    const attrs = [
      { name: 'commonName', value: subject.commonName || 'E-Signature Certificate' },
      { name: 'countryName', value: subject.country || 'US' },
      { shortName: 'ST', value: subject.state || 'CA' },
      { name: 'localityName', value: subject.locality || 'San Francisco' },
      { name: 'organizationName', value: subject.organization || 'E-Signature App' },
      { shortName: 'OU', value: subject.organizationalUnit || 'Digital Signatures' }
    ];
    
    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.sign(keyPair.privateKey);
    
    return forge.pki.certificateToPem(cert);
  } catch (error) {
    logger.error('Certificate generation error:', error);
    throw new Error('Failed to generate certificate');
  }
};

// Validate file integrity
export const validateFileIntegrity = (fileBuffer, expectedChecksum) => {
  const actualChecksum = hash(fileBuffer);
  return actualChecksum === expectedChecksum;
};

// Generate timestamp for signatures
export const generateTimestamp = () => {
  return {
    timestamp: new Date().toISOString(),
    unix: Math.floor(Date.now() / 1000),
    hash: hash(Date.now().toString())
  };
};