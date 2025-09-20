# Deployment Guide for E-Signature Application

This guide covers deployment options for the e-signature application, from local development to production deployment.

## Table of Contents
1. [Local Development Setup](#local-development)
2. [Docker Deployment](#docker-deployment)
3. [Production Deployment](#production-deployment)
4. [Environment Configuration](#environment-configuration)
5. [Database Migration](#database-migration)
6. [Monitoring and Logging](#monitoring)
7. [Troubleshooting](#troubleshooting)

## Local Development Setup {#local-development}

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+
- Redis (optional, for session storage)
- AWS CLI configured (for S3 and SES)

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd Sign

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../
npm install
```

### 2. Database Setup

```bash
# Create PostgreSQL database
createdb esign_db

# Set up environment variables
cp backend/.env.example backend/.env
# Edit backend/.env with your database credentials

# Generate Prisma client and run migrations
cd backend
npx prisma generate
npx prisma migrate dev --name init
```

### 3. Start Development Servers

```bash
# Terminal 1: Start backend server
cd backend
npm run dev

# Terminal 2: Start frontend server
cd ../
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3001
- API Documentation: http://localhost:3001/api-docs

## Docker Deployment {#docker-deployment}

### 1. Create Docker Files

Create `backend/Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Generate Prisma client
RUN npx prisma generate

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001

# Change ownership
RUN chown -R nodejs:nodejs /app
USER nodejs

EXPOSE 3001

CMD ["npm", "start"]
```

Create `Dockerfile` (for frontend):

```dockerfile
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build application
RUN npm run build

# Production stage
FROM nginx:alpine

# Copy built files
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

Create `nginx.conf`:

```nginx
events {
    worker_connections 1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    server {
        listen 80;
        server_name localhost;
        root /usr/share/nginx/html;
        index index.html;

        # Handle client-side routing
        location / {
            try_files $uri $uri/ /index.html;
        }

        # API proxy
        location /api {
            proxy_pass http://backend:3001;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }

        # Socket.IO proxy
        location /socket.io {
            proxy_pass http://backend:3001;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
}
```

### 2. Create Docker Compose

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:14-alpine
    environment:
      POSTGRES_DB: esign_db
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 30s
      timeout: 10s
      retries: 3

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://postgres:password@postgres:5432/esign_db
      - JWT_SECRET=your-jwt-secret-here
      - JWT_REFRESH_SECRET=your-refresh-secret-here
      - AWS_REGION=us-east-1
      - AWS_ACCESS_KEY_ID=${AWS_ACCESS_KEY_ID}
      - AWS_SECRET_ACCESS_KEY=${AWS_SECRET_ACCESS_KEY}
      - AWS_S3_BUCKET=${AWS_S3_BUCKET}
      - SES_FROM_EMAIL=${SES_FROM_EMAIL}
      - ENCRYPTION_KEY=your-32-character-encryption-key
      - FRONTEND_URL=http://localhost
    ports:
      - "3001:3001"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_started
    volumes:
      - ./backend/uploads:/app/uploads

  frontend:
    build:
      context: .
      dockerfile: Dockerfile
    environment:
      - VITE_API_URL=http://localhost:3001/api
      - VITE_SOCKET_URL=http://localhost:3001
    ports:
      - "80:80"
    depends_on:
      - backend

volumes:
  postgres_data:
  redis_data:
```

### 3. Deploy with Docker Compose

```bash
# Create environment file
cp .env.example .env
# Edit .env with your configuration

# Build and start services
docker-compose up -d

# Run database migrations
docker-compose exec backend npx prisma migrate deploy

# Check logs
docker-compose logs -f
```

## Production Deployment {#production-deployment}

### Option 1: AWS ECS with Fargate

#### 1. Create ECS Task Definition

Create `ecs-task-definition.json`:

```json
{
  "family": "esign-app",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "1024",
  "memory": "2048",
  "executionRoleArn": "arn:aws:iam::YOUR-ACCOUNT:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::YOUR-ACCOUNT:role/ESignApplicationRole",
  "containerDefinitions": [
    {
      "name": "backend",
      "image": "YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-backend:latest",
      "portMappings": [
        {
          "containerPort": 3001,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "PORT",
          "value": "3001"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:YOUR-ACCOUNT:secret:esign/database-url"
        },
        {
          "name": "JWT_SECRET",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:YOUR-ACCOUNT:secret:esign/jwt-secret"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/esign-app",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      },
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:3001/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3,
        "startPeriod": 60
      }
    },
    {
      "name": "frontend",
      "image": "YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-frontend:latest",
      "portMappings": [
        {
          "containerPort": 80,
          "protocol": "tcp"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/esign-app",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

#### 2. Deploy to ECS

```bash
# Create ECR repositories
aws ecr create-repository --repository-name esign-backend
aws ecr create-repository --repository-name esign-frontend

# Build and push images
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com

# Build and tag backend image
docker build -t esign-backend ./backend
docker tag esign-backend:latest YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-backend:latest
docker push YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-backend:latest

# Build and tag frontend image
docker build -t esign-frontend .
docker tag esign-frontend:latest YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-frontend:latest
docker push YOUR-ACCOUNT.dkr.ecr.us-east-1.amazonaws.com/esign-frontend:latest

# Register task definition
aws ecs register-task-definition --cli-input-json file://ecs-task-definition.json

# Create ECS service
aws ecs create-service \
  --cluster esign-cluster \
  --service-name esign-service \
  --task-definition esign-app:1 \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-12345,subnet-67890],securityGroups=[sg-abcdef],assignPublicIp=ENABLED}"
```

### Option 2: Kubernetes Deployment

#### 1. Create Kubernetes Manifests

Create `k8s/namespace.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: esign-app
```

Create `k8s/configmap.yaml`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: esign-config
  namespace: esign-app
data:
  NODE_ENV: "production"
  AWS_REGION: "us-east-1"
  FRONTEND_URL: "https://your-domain.com"
```

Create `k8s/secret.yaml`:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: esign-secrets
  namespace: esign-app
type: Opaque
stringData:
  DATABASE_URL: "postgresql://username:password@postgres:5432/esign_db"
  JWT_SECRET: "your-jwt-secret"
  JWT_REFRESH_SECRET: "your-refresh-secret"
  AWS_ACCESS_KEY_ID: "your-access-key"
  AWS_SECRET_ACCESS_KEY: "your-secret-key"
  ENCRYPTION_KEY: "your-encryption-key"
```

Create `k8s/backend-deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: esign-backend
  namespace: esign-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: esign-backend
  template:
    metadata:
      labels:
        app: esign-backend
    spec:
      containers:
      - name: backend
        image: your-registry/esign-backend:latest
        ports:
        - containerPort: 3001
        envFrom:
        - configMapRef:
            name: esign-config
        - secretRef:
            name: esign-secrets
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 5
          periodSeconds: 5
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "500m"
---
apiVersion: v1
kind: Service
metadata:
  name: esign-backend-service
  namespace: esign-app
spec:
  selector:
    app: esign-backend
  ports:
  - port: 3001
    targetPort: 3001
  type: ClusterIP
```

#### 2. Deploy to Kubernetes

```bash
# Apply manifests
kubectl apply -f k8s/

# Check deployment status
kubectl get pods -n esign-app
kubectl get services -n esign-app

# View logs
kubectl logs -f deployment/esign-backend -n esign-app
```

### Option 3: Traditional VPS/Server Deployment

#### 1. Server Setup Script

Create `scripts/deploy-server.sh`:

```bash
#!/bin/bash

# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt install postgresql postgresql-contrib -y
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Install Nginx
sudo apt install nginx -y
sudo systemctl start nginx
sudo systemctl enable nginx

# Install PM2 for process management
sudo npm install -g pm2

# Create application user
sudo useradd -m -s /bin/bash esign
sudo usermod -aG sudo esign

# Create application directory
sudo mkdir -p /var/www/esign
sudo chown esign:esign /var/www/esign

# Setup PostgreSQL database
sudo -u postgres createdb esign_db
sudo -u postgres createuser esign
sudo -u postgres psql -c "ALTER USER esign WITH PASSWORD 'secure_password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE esign_db TO esign;"

echo "Server setup complete!"
```

#### 2. Application Deployment Script

Create `scripts/deploy-app.sh`:

```bash
#!/bin/bash

APP_DIR="/var/www/esign"
REPO_URL="your-git-repository-url"

# Clone or update repository
if [ -d "$APP_DIR/.git" ]; then
    cd $APP_DIR
    git pull origin main
else
    git clone $REPO_URL $APP_DIR
    cd $APP_DIR
fi

# Install backend dependencies
cd backend
npm ci --production
npx prisma generate
npx prisma migrate deploy

# Build frontend
cd ../
npm ci
npm run build

# Copy built frontend to nginx
sudo cp -r dist/* /var/www/html/

# Create PM2 ecosystem file
cat > ecosystem.config.js << EOF
module.exports = {
  apps: [{
    name: 'esign-backend',
    script: './backend/server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
EOF

# Start application with PM2
pm2 start ecosystem.config.js
pm2 save
pm2 startup

echo "Application deployed successfully!"
```

#### 3. Nginx Configuration

Create `/etc/nginx/sites-available/esign`:

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    # SSL configuration
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    # Frontend
    location / {
        root /var/www/html;
        index index.html;
        try_files $uri $uri/ /index.html;
    }

    # API
    location /api {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Socket.IO
    location /socket.io {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
    add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'" always;
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/esign /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

## Environment Configuration {#environment-configuration}

### Production Environment Variables

Create a comprehensive `.env.production`:

```bash
# Application
NODE_ENV=production
PORT=3001
FRONTEND_URL=https://your-domain.com

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/esign_db

# JWT
JWT_SECRET=your-super-secure-jwt-secret-here
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=your-super-secure-refresh-secret-here
JWT_REFRESH_EXPIRES_IN=7d

# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your-access-key-id
AWS_SECRET_ACCESS_KEY=your-secret-access-key
AWS_S3_BUCKET=your-esign-documents-bucket

# SES
AWS_SES_REGION=us-east-1
SES_FROM_EMAIL=noreply@your-domain.com
SES_FROM_NAME=E-Signature App

# Encryption
ENCRYPTION_KEY=your-32-character-encryption-key-here
BCRYPT_ROUNDS=12

# File Upload
MAX_FILE_SIZE=10485760

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info
LOG_FILE=./logs/app.log

# Redis (if using)
REDIS_URL=redis://localhost:6379

# Socket.IO
SOCKET_IO_CORS_ORIGIN=https://your-domain.com
```

### Environment Validation

Create `scripts/validate-production-env.js`:

```javascript
const fs = require('fs');
const path = require('path');

const requiredVars = [
  'NODE_ENV',
  'DATABASE_URL',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_S3_BUCKET',
  'SES_FROM_EMAIL',
  'ENCRYPTION_KEY',
  'FRONTEND_URL'
];

console.log('🔍 Validating production environment...');

// Check if all required variables are set
const missing = requiredVars.filter(varName => !process.env[varName]);

if (missing.length > 0) {
  console.error('❌ Missing required environment variables:');
  missing.forEach(varName => console.error(`   - ${varName}`));
  process.exit(1);
}

// Validate specific formats
const validations = [
  {
    name: 'DATABASE_URL',
    test: (value) => value.startsWith('postgresql://'),
    message: 'DATABASE_URL must be a valid PostgreSQL connection string'
  },
  {
    name: 'JWT_SECRET',
    test: (value) => value.length >= 32,
    message: 'JWT_SECRET must be at least 32 characters long'
  },
  {
    name: 'ENCRYPTION_KEY',
    test: (value) => value.length === 32,
    message: 'ENCRYPTION_KEY must be exactly 32 characters long'
  },
  {
    name: 'FRONTEND_URL',
    test: (value) => value.startsWith('https://') || value.startsWith('http://'),
    message: 'FRONTEND_URL must be a valid URL'
  }
];

const validationErrors = [];
validations.forEach(({ name, test, message }) => {
  if (!test(process.env[name])) {
    validationErrors.push(`${name}: ${message}`);
  }
});

if (validationErrors.length > 0) {
  console.error('❌ Environment validation errors:');
  validationErrors.forEach(error => console.error(`   - ${error}`));
  process.exit(1);
}

console.log('✅ All environment variables are valid');

// Test database connection
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

prisma.$connect()
  .then(() => {
    console.log('✅ Database connection successful');
    return prisma.$disconnect();
  })
  .catch((error) => {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  });
```

## Database Migration {#database-migration}

### Production Migration Script

Create `scripts/migrate-production.sh`:

```bash
#!/bin/bash

echo "🚀 Starting production database migration..."

# Backup database
echo "📦 Creating database backup..."
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d_%H%M%S).sql

# Run migrations
echo "🔄 Running database migrations..."
npx prisma migrate deploy

# Verify migration
echo "🔍 Verifying migration..."
npx prisma db pull --print

echo "✅ Database migration completed successfully!"
```

### Rollback Script

Create `scripts/rollback-migration.sh`:

```bash
#!/bin/bash

if [ -z "$1" ]; then
    echo "Usage: $0 <backup_file>"
    exit 1
fi

BACKUP_FILE=$1

echo "⚠️  Rolling back database to backup: $BACKUP_FILE"
echo "This will DESTROY all current data. Are you sure? (yes/no)"
read confirmation

if [ "$confirmation" = "yes" ]; then
    echo "🔄 Restoring database from backup..."
    psql $DATABASE_URL < $BACKUP_FILE
    echo "✅ Database rollback completed"
else
    echo "❌ Rollback cancelled"
fi
```

## Monitoring and Logging {#monitoring}

### Health Check Endpoint

Add to `backend/server.js`:

```javascript
// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.env.npm_package_version || '1.0.0'
  });
});
```

### PM2 Monitoring

```bash
# Monitor processes
pm2 monit

# View logs
pm2 logs esign-backend

# Restart application
pm2 restart esign-backend

# View process info
pm2 info esign-backend
```

### Log Rotation

Create `/etc/logrotate.d/esign`:

```
/var/www/esign/logs/*.log {
    daily
    missingok
    rotate 52
    compress
    delaycompress
    notifempty
    create 644 esign esign
    postrotate
        pm2 reloadLogs
    endscript
}
```

## Troubleshooting {#troubleshooting}

### Common Issues

#### 1. Database Connection Issues

```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Check database connectivity
psql $DATABASE_URL -c "SELECT 1;"

# View PostgreSQL logs
sudo tail -f /var/log/postgresql/postgresql-*.log
```

#### 2. File Upload Issues

```bash
# Check S3 permissions
aws s3 ls s3://your-bucket-name

# Test S3 upload
aws s3 cp test.txt s3://your-bucket-name/test.txt

# Check disk space
df -h
```

#### 3. Email Delivery Issues

```bash
# Check SES sending statistics
aws ses get-send-statistics

# Verify email address
aws ses get-identity-verification-attributes --identities your-email@domain.com

# Check SES reputation
aws ses get-reputation
```

#### 4. Performance Issues

```bash
# Check system resources
htop
free -h
iostat -x 1

# Check application metrics
pm2 monit

# Analyze slow queries
tail -f /var/log/postgresql/postgresql-*.log | grep "slow query"
```

### Debugging Commands

```bash
# View application logs
pm2 logs esign-backend --lines 100

# Check nginx error logs
sudo tail -f /var/log/nginx/error.log

# Monitor system resources
watch -n 1 'ps aux --sort=-%cpu | head -20'

# Check network connections
netstat -tulpn | grep :3001

# Test API endpoints
curl -X GET http://localhost:3001/health
curl -X GET http://localhost:3001/api/auth/me -H "Authorization: Bearer YOUR_TOKEN"
```

### Performance Optimization

#### 1. Database Optimization

```sql
-- Add indexes for frequently queried columns
CREATE INDEX idx_envelopes_created_by ON envelopes(created_by_id);
CREATE INDEX idx_envelopes_status ON envelopes(status);
CREATE INDEX idx_signatures_envelope ON signatures(envelope_id);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);

-- Analyze query performance
EXPLAIN ANALYZE SELECT * FROM envelopes WHERE status = 'SENT';
```

#### 2. Application Optimization

```javascript
// Enable compression
app.use(compression());

// Set up caching headers
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') {
    res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
  }
  next();
});

// Connection pooling
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
  log: ['query', 'info', 'warn', 'error'],
});
```

This deployment guide covers various deployment scenarios and should help you get the e-signature application running in production successfully.