import AWS from 'aws-sdk';
import { logger } from '../utils/logger.js';

let s3, ses;

export const initializeAWS = async () => {
  try {
    // Configure AWS
    AWS.config.update({
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      region: process.env.AWS_REGION || 'us-east-1'
    });

    // Initialize S3
    s3 = new AWS.S3({
      apiVersion: '2006-03-01',
      signatureVersion: 'v4'
    });

    // Initialize SES
    ses = new AWS.SES({
      apiVersion: '2010-12-01'
    });

    // Test S3 connection
    try {
      await s3.headBucket({ Bucket: process.env.AWS_S3_BUCKET }).promise();
      logger.info(`S3 bucket '${process.env.AWS_S3_BUCKET}' is accessible`);
    } catch (error) {
      if (error.code === 'NotFound') {
        logger.warn(`S3 bucket '${process.env.AWS_S3_BUCKET}' not found. Creating bucket...`);
        await s3.createBucket({ 
          Bucket: process.env.AWS_S3_BUCKET,
          CreateBucketConfiguration: {
            LocationConstraint: process.env.AWS_REGION !== 'us-east-1' ? process.env.AWS_REGION : undefined
          }
        }).promise();
        
        // Enable versioning
        await s3.putBucketVersioning({
          Bucket: process.env.AWS_S3_BUCKET,
          VersioningConfiguration: {
            Status: 'Enabled'
          }
        }).promise();

        // Set bucket encryption
        await s3.putBucketEncryption({
          Bucket: process.env.AWS_S3_BUCKET,
          ServerSideEncryptionConfiguration: {
            Rules: [{
              ApplyServerSideEncryptionByDefault: {
                SSEAlgorithm: 'AES256'
              }
            }]
          }
        }).promise();

        logger.info(`S3 bucket '${process.env.AWS_S3_BUCKET}' created successfully`);
      } else {
        throw error;
      }
    }

    // Test SES connection
    try {
      await ses.getIdentityVerificationAttributes({
        Identities: [process.env.AWS_SES_FROM_EMAIL]
      }).promise();
      logger.info('SES is accessible');
    } catch (error) {
      logger.warn('SES verification failed:', error.message);
    }

    logger.info('AWS services initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize AWS services:', error);
    throw error;
  }
};

export const getS3Client = () => {
  if (!s3) {
    throw new Error('S3 not initialized. Call initializeAWS() first.');
  }
  return s3;
};

export const getSESClient = () => {
  if (!ses) {
    throw new Error('SES not initialized. Call initializeAWS() first.');
  }
  return ses;
};

// S3 utility functions
export const generatePresignedUrl = (key, operation = 'getObject', expiresIn = 3600) => {
  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Expires: expiresIn
  };

  return s3.getSignedUrl(operation, params);
};

export const uploadToS3 = async (key, body, contentType, metadata = {}) => {
  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
    ServerSideEncryption: 'AES256',
    Metadata: metadata
  };

  return await s3.upload(params).promise();
};

export const deleteFromS3 = async (key) => {
  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key
  };

  return await s3.deleteObject(params).promise();
};

export const getFromS3 = async (key) => {
  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key
  };

  return await s3.getObject(params).promise();
};

// SES utility functions
export const sendEmail = async (to, subject, htmlBody, textBody = null) => {
  const params = {
    Source: process.env.AWS_SES_FROM_EMAIL,
    Destination: {
      ToAddresses: Array.isArray(to) ? to : [to]
    },
    Message: {
      Subject: {
        Data: subject,
        Charset: 'UTF-8'
      },
      Body: {
        Html: {
          Data: htmlBody,
          Charset: 'UTF-8'
        }
      }
    }
  };

  if (textBody) {
    params.Message.Body.Text = {
      Data: textBody,
      Charset: 'UTF-8'
    };
  }

  return await ses.sendEmail(params).promise();
};

export { s3, ses };