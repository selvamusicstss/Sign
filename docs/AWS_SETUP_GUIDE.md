# AWS Configuration Guide for E-Signature Application

This guide provides step-by-step instructions for setting up AWS services required for the e-signature application.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [S3 Setup for Document Storage](#s3-setup)
3. [SES Setup for Email Notifications](#ses-setup)
4. [Lambda Functions (Optional)](#lambda-setup)
5. [Cognito Setup (Optional)](#cognito-setup)
6. [IAM Roles and Policies](#iam-setup)
7. [Environment Configuration](#environment-config)
8. [Security Best Practices](#security-practices)

## Prerequisites

1. AWS Account with appropriate permissions
2. AWS CLI installed and configured
3. Node.js and npm installed
4. Basic understanding of AWS services

## S3 Setup for Document Storage {#s3-setup}

### 1. Create S3 Bucket

```bash
# Create bucket (replace with your unique bucket name)
aws s3 mb s3://your-esign-documents-bucket --region us-east-1

# Enable versioning
aws s3api put-bucket-versioning \
  --bucket your-esign-documents-bucket \
  --versioning-configuration Status=Enabled
```

### 2. Configure Bucket Policy

Create a bucket policy file `s3-bucket-policy.json`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureConnections",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::your-esign-documents-bucket",
        "arn:aws:s3:::your-esign-documents-bucket/*"
      ],
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "false"
        }
      }
    },
    {
      "Sid": "AllowApplicationAccess",
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::YOUR-ACCOUNT-ID:role/ESignApplicationRole"
      },
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::your-esign-documents-bucket/*"
    }
  ]
}
```

Apply the policy:

```bash
aws s3api put-bucket-policy \
  --bucket your-esign-documents-bucket \
  --policy file://s3-bucket-policy.json
```

### 3. Enable Server-Side Encryption

```bash
# Enable AES-256 encryption
aws s3api put-bucket-encryption \
  --bucket your-esign-documents-bucket \
  --server-side-encryption-configuration '{
    "Rules": [
      {
        "ApplyServerSideEncryptionByDefault": {
          "SSEAlgorithm": "AES256"
        }
      }
    ]
  }'
```

### 4. Configure CORS

Create `cors-config.json`:

```json
{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
      "AllowedOrigins": ["https://your-frontend-domain.com", "http://localhost:5173"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}
```

Apply CORS configuration:

```bash
aws s3api put-bucket-cors \
  --bucket your-esign-documents-bucket \
  --cors-configuration file://cors-config.json
```

## SES Setup for Email Notifications {#ses-setup}

### 1. Verify Email Addresses

```bash
# Verify sender email address
aws ses verify-email-identity --email-address noreply@yourdomain.com

# Check verification status
aws ses get-identity-verification-attributes \
  --identities noreply@yourdomain.com
```

### 2. Create Email Templates

Create signing invitation template:

```bash
aws ses create-template --template '{
  "TemplateName": "SigningInvitation",
  "Subject": "Document Signature Request - {{title}}",
  "HtmlPart": "<!DOCTYPE html><html><head><title>Signature Request</title></head><body><h2>Document Signature Request</h2><p>Hi {{recipientName}},</p><p>You have been requested to sign a document: <strong>{{title}}</strong></p><p><a href=\"{{signingUrl}}\" style=\"background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;\">Sign Document</a></p><p>Best regards,<br>{{senderName}}</p></body></html>",
  "TextPart": "Hi {{recipientName}},\n\nYou have been requested to sign a document: {{title}}\n\nPlease visit: {{signingUrl}}\n\nBest regards,\n{{senderName}}"
}'
```

### 3. Configure SNS for Bounce/Complaint Handling

```bash
# Create SNS topic for bounces
aws sns create-topic --name ses-bounces

# Create SNS topic for complaints
aws sns create-topic --name ses-complaints

# Set up configuration set
aws ses create-configuration-set --configuration-set Name=esign-config-set

# Add event destination for bounces
aws ses create-configuration-set-event-destination \
  --configuration-set-name esign-config-set \
  --event-destination '{
    "Name": "bounce-destination",
    "Enabled": true,
    "MatchingEventTypes": ["bounce"],
    "SNSDestination": {
      "TopicARN": "arn:aws:sns:us-east-1:YOUR-ACCOUNT-ID:ses-bounces"
    }
  }'
```

### 4. Request Production Access

For production use, request to move out of SES sandbox:

1. Go to AWS SES Console
2. Navigate to "Sending statistics"
3. Click "Request a sending quota increase"
4. Fill out the form with your use case details

## Lambda Functions (Optional) {#lambda-setup}

### 1. Document Processing Lambda

Create `document-processor/index.js`:

```javascript
const AWS = require('aws-sdk');
const s3 = new AWS.S3();

exports.handler = async (event) => {
  try {
    const { bucket, key } = event.Records[0].s3;
    
    // Process document (e.g., extract metadata, generate thumbnails)
    const object = await s3.getObject({ Bucket: bucket.name, Key: key }).promise();
    
    // Your processing logic here
    
    return {
      statusCode: 200,
      body: JSON.stringify({ message: 'Document processed successfully' })
    };
  } catch (error) {
    console.error('Error processing document:', error);
    throw error;
  }
};
```

Deploy Lambda function:

```bash
# Create deployment package
zip -r document-processor.zip document-processor/

# Create Lambda function
aws lambda create-function \
  --function-name document-processor \
  --runtime nodejs18.x \
  --role arn:aws:iam::YOUR-ACCOUNT-ID:role/lambda-execution-role \
  --handler index.handler \
  --zip-file fileb://document-processor.zip
```

### 2. Signature Verification Lambda

Create `signature-verifier/index.js`:

```javascript
const crypto = require('crypto');

exports.handler = async (event) => {
  try {
    const { signature, publicKey, data } = JSON.parse(event.body);
    
    // Verify digital signature
    const verifier = crypto.createVerify('SHA256');
    verifier.update(data);
    const isValid = verifier.verify(publicKey, signature, 'base64');
    
    return {
      statusCode: 200,
      body: JSON.stringify({ isValid })
    };
  } catch (error) {
    console.error('Error verifying signature:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Verification failed' })
    };
  }
};
```

## Cognito Setup (Optional) {#cognito-setup}

### 1. Create User Pool

```bash
aws cognito-idp create-user-pool \
  --pool-name esign-user-pool \
  --policies '{
    "PasswordPolicy": {
      "MinimumLength": 8,
      "RequireUppercase": true,
      "RequireLowercase": true,
      "RequireNumbers": true,
      "RequireSymbols": true
    }
  }' \
  --auto-verified-attributes email \
  --username-attributes email
```

### 2. Create User Pool Client

```bash
aws cognito-idp create-user-pool-client \
  --user-pool-id us-east-1_XXXXXXXXX \
  --client-name esign-app-client \
  --generate-secret \
  --explicit-auth-flows ADMIN_NO_SRP_AUTH USER_PASSWORD_AUTH
```

## IAM Roles and Policies {#iam-setup}

### 1. Application Role

Create `esign-app-policy.json`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::your-esign-documents-bucket/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:SendTemplatedEmail",
        "ses:SendRawEmail"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "lambda:InvokeFunction"
      ],
      "Resource": [
        "arn:aws:lambda:*:*:function:document-processor",
        "arn:aws:lambda:*:*:function:signature-verifier"
      ]
    }
  ]
}
```

Create the role:

```bash
# Create trust policy
cat > trust-policy.json << EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "ec2.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

# Create role
aws iam create-role \
  --role-name ESignApplicationRole \
  --assume-role-policy-document file://trust-policy.json

# Attach policy
aws iam create-policy \
  --policy-name ESignApplicationPolicy \
  --policy-document file://esign-app-policy.json

aws iam attach-role-policy \
  --role-name ESignApplicationRole \
  --policy-arn arn:aws:iam::YOUR-ACCOUNT-ID:policy/ESignApplicationPolicy
```

### 2. Lambda Execution Role

```bash
# Create Lambda execution role
aws iam create-role \
  --role-name lambda-execution-role \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [
      {
        "Effect": "Allow",
        "Principal": {
          "Service": "lambda.amazonaws.com"
        },
        "Action": "sts:AssumeRole"
      }
    ]
  }'

# Attach basic execution policy
aws iam attach-role-policy \
  --role-name lambda-execution-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

# Attach S3 access policy
aws iam attach-role-policy \
  --role-name lambda-execution-role \
  --policy-arn arn:aws:iam::YOUR-ACCOUNT-ID:policy/ESignApplicationPolicy
```

## Environment Configuration {#environment-config}

### Backend Environment Variables

Create `.env` file in backend directory:

```bash
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/esign_db"

# JWT
JWT_SECRET="your-super-secret-jwt-key-here"
JWT_EXPIRES_IN="15m"
JWT_REFRESH_SECRET="your-refresh-secret-here"
JWT_REFRESH_EXPIRES_IN="7d"

# AWS Configuration
AWS_REGION="us-east-1"
AWS_ACCESS_KEY_ID="your-access-key-id"
AWS_SECRET_ACCESS_KEY="your-secret-access-key"
AWS_S3_BUCKET="your-esign-documents-bucket"

# SES Configuration
AWS_SES_REGION="us-east-1"
SES_FROM_EMAIL="noreply@yourdomain.com"
SES_FROM_NAME="E-Signature App"

# Encryption
ENCRYPTION_KEY="your-32-character-encryption-key"
BCRYPT_ROUNDS="12"

# Application
NODE_ENV="production"
PORT="3001"
FRONTEND_URL="https://your-frontend-domain.com"

# File Upload
MAX_FILE_SIZE="10485760"  # 10MB in bytes

# Rate Limiting
RATE_LIMIT_WINDOW_MS="900000"  # 15 minutes
RATE_LIMIT_MAX_REQUESTS="100"
```

### Frontend Environment Variables

Create `.env` file in frontend directory:

```bash
VITE_API_URL="https://your-api-domain.com/api"
VITE_SOCKET_URL="https://your-api-domain.com"
VITE_APP_NAME="E-Signature App"
VITE_MAX_FILE_SIZE="10485760"
```

## Security Best Practices {#security-practices}

### 1. S3 Security

- Enable bucket versioning for document history
- Use server-side encryption (SSE-S3 or SSE-KMS)
- Implement bucket policies with least privilege
- Enable access logging
- Use presigned URLs with short expiration times

### 2. SES Security

- Verify all sender domains/emails
- Use configuration sets for tracking
- Implement bounce and complaint handling
- Monitor sending quotas and reputation

### 3. IAM Security

- Use least privilege principle
- Rotate access keys regularly
- Use IAM roles instead of access keys when possible
- Enable MFA for sensitive operations

### 4. Application Security

- Store secrets in AWS Secrets Manager or Parameter Store
- Use HTTPS everywhere
- Implement proper CORS policies
- Enable CloudTrail for audit logging

## Deployment Scripts

### 1. Infrastructure Setup Script

Create `scripts/setup-aws.sh`:

```bash
#!/bin/bash

# Set variables
BUCKET_NAME="your-esign-documents-bucket"
REGION="us-east-1"
ACCOUNT_ID="your-account-id"

echo "Setting up AWS infrastructure for E-Signature App..."

# Create S3 bucket
echo "Creating S3 bucket..."
aws s3 mb s3://$BUCKET_NAME --region $REGION

# Enable versioning
echo "Enabling S3 versioning..."
aws s3api put-bucket-versioning \
  --bucket $BUCKET_NAME \
  --versioning-configuration Status=Enabled

# Enable encryption
echo "Enabling S3 encryption..."
aws s3api put-bucket-encryption \
  --bucket $BUCKET_NAME \
  --server-side-encryption-configuration '{
    "Rules": [
      {
        "ApplyServerSideEncryptionByDefault": {
          "SSEAlgorithm": "AES256"
        }
      }
    ]
  }'

# Verify SES email
echo "Please verify your SES email address manually in the AWS Console"
echo "Email to verify: noreply@yourdomain.com"

echo "AWS infrastructure setup complete!"
echo "Don't forget to:"
echo "1. Update your .env files with the correct values"
echo "2. Verify your SES email address"
echo "3. Request production access for SES if needed"
```

### 2. Environment Validation Script

Create `scripts/validate-env.js`:

```javascript
const requiredEnvVars = [
  'DATABASE_URL',
  'JWT_SECRET',
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_S3_BUCKET',
  'SES_FROM_EMAIL',
  'ENCRYPTION_KEY'
];

console.log('Validating environment variables...');

const missing = requiredEnvVars.filter(varName => !process.env[varName]);

if (missing.length > 0) {
  console.error('Missing required environment variables:');
  missing.forEach(varName => console.error(`- ${varName}`));
  process.exit(1);
}

console.log('All required environment variables are set ✓');

// Test AWS connectivity
const AWS = require('aws-sdk');
const s3 = new AWS.S3();

s3.headBucket({ Bucket: process.env.AWS_S3_BUCKET }, (err, data) => {
  if (err) {
    console.error('S3 bucket access test failed:', err.message);
    process.exit(1);
  }
  console.log('S3 bucket access test passed ✓');
});
```

## Monitoring and Logging

### 1. CloudWatch Setup

```bash
# Create log group for application logs
aws logs create-log-group --log-group-name /aws/esign-app

# Create custom metrics for monitoring
aws cloudwatch put-metric-data \
  --namespace "ESignApp" \
  --metric-data MetricName=DocumentsUploaded,Value=1,Unit=Count
```

### 2. CloudTrail Setup

```bash
# Create CloudTrail for API auditing
aws cloudtrail create-trail \
  --name esign-audit-trail \
  --s3-bucket-name your-cloudtrail-bucket \
  --include-global-service-events \
  --is-multi-region-trail
```

This completes the AWS setup guide. Make sure to replace placeholder values with your actual AWS account details and domain names.