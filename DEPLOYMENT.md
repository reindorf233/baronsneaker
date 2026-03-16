# 🚀 Baron Sneakers - Vercel + Supabase Deployment Guide

## 📋 **DEPLOYMENT STEPS**

### **Step 1: Create GitHub Repository**
1. Go to [github.com](https://github.com)
2. Click "New repository"
3. Repository name: `baronsneaker`
4. Description: `Baron Sneakers - Premium E-commerce Platform for Ghana`
5. Make it **Public**
6. Click "Create repository"

### **Step 2: Push Code to GitHub**
```bash
# Initialize git in your project folder
cd "C:/Users/OBED/Desktop/baron site"
git init
git add .
git commit -m "Initial commit - Baron Sneakers E-commerce Platform"

# Add remote (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/baronsneaker.git
git branch -M main
git push -u origin main
```

### **Step 3: Connect to Vercel**
1. Go to [vercel.com](https://vercel.com)
2. Click "Add New..." → "Project"
3. Import your `baronsneaker` repository
4. Vercel will auto-detect it as a Node.js project

### **Step 4: Configure Vercel Environment Variables**
In Vercel dashboard → Settings → Environment Variables:

```bash
# Supabase Configuration
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-anon-public-key-here
SUPABASE_SERVICE_KEY=your-service-role-secret-key-here

# JWT & Admin
JWT_SECRET=make-this-very-long-and-random-123456
ADMIN_EMAIL=baronsoftlife@gmail.com
ADMIN_PASSWORD=4010Barca1City1

# Paystack
PAYSTACK_SECRET_KEY=sk_test_your-paystack-secret-key
PAYSTACK_PUBLIC_KEY=pk_test_your-paystack-public-key

# Server
PORT=3000
```

### **Step 5: Update Vercel Configuration**
Create `vercel.json` in project root:

```json
{
  "version": 2,
  "builds": [
    {
      "src": "server.js",
      "use": "@vercel/node"
    },
    {
      "src": "public/**/*",
      "use": "@vercel/static"
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "/server.js"
    },
    {
      "src": "/(.*)",
      "dest": "/public/$1"
    }
  ]
}
```

### **Step 6: Update Server for Vercel**
Modify `server.js` to work with Vercel:

```javascript
// Add at the end of server.js
module.exports = app;

// For Vercel serverless deployment
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`\n  Baron Sneakers server running`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Admin:   http://localhost:${PORT} → footer → ADMIN LOGIN\n`);
  });
}
```

---

## 🔗 **Supabase Integration**

### **1. Get Supabase Credentials**
1. Go to [supabase.com](https://supabase.com)
2. Select your project
3. Settings → API
4. Copy:
   - **Project URL**
   - **anon public** key
   - **service_role** key

### **2. Run Database Schema**
1. In Supabase → SQL Editor
2. Paste entire `supabase-schema.sql`
3. Click "Run"

### **3. Configure Storage**
1. Supabase → Storage
2. Create bucket: `product-images`
3. Set as **Public**
4. Add Row Level Security policies

---

## 🚀 **DEPLOYMENT COMMANDS**

### **Quick Deploy (after GitHub setup)**
```bash
# Push changes to trigger Vercel deployment
git add .
git commit -m "Deploy to Vercel"
git push origin main
```

### **Manual Vercel Deploy**
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy from project folder
cd "C:/Users/OBED/Desktop/baron site"
vercel --prod
```

---

## 🔧 **FILES NEEDED FOR DEPLOYMENT**

### **1. vercel.json** (create this file)
```json
{
  "version": 2,
  "builds": [
    {
      "src": "server.js",
      "use": "@vercel/node"
    }
  ],
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "/server.js"
    },
    {
      "src": "/(.*)",
      "dest": "/public/$1"
    }
  ]
}
```

### **2. .gitignore** (create this file)
```
node_modules/
.env
.env.local
.env.production
.DS_Store
*.log
```

### **3. public folder structure**
```
public/
├── index.html
├── style.css
├── api.js
├── app.js
└── README.md
```

---

## 🎯 **AFTER DEPLOYMENT**

### **1. Test Live Site**
- Your site will be available at: `https://baronsneaker.vercel.app`
- Test all features: products, cart, admin, payments

### **2. Configure Custom Domain (optional)**
1. Vercel → Settings → Domains
2. Add your custom domain
3. Update DNS records

### **3. Monitor Performance**
1. Vercel Analytics
2. Supabase Logs
3. Paystack Dashboard

---

## 🚨 **IMPORTANT NOTES**

### **Environment Variables**
- **Never commit `.env` to Git**
- Always use Vercel Environment Variables for production
- Use different keys for test vs production

### **Database Security**
- Supabase Row Level Security is configured
- Service role key should only be used server-side
- Anon key is safe for client-side use

### **Payment Testing**
- Use Paystack test keys for development
- Switch to live keys before going live
- Test mobile money payments thoroughly

---

## 🎉 **GO LIVE CHECKLIST**

- [ ] GitHub repository created and code pushed
- [ ] Supabase project set up with schema
- [ ] Vercel project imported from GitHub
- [ ] Environment variables configured in Vercel
- [ ] Custom domain configured (optional)
- [ ] Paystack keys updated to production
- [ ] Test all functionality on live site
- [ ] Monitor for any issues

---

## 📞 **SUPPORT**

If you need help:
1. Check Vercel deployment logs
2. Review Supabase error logs
3. Verify environment variables
4. Test API endpoints individually

Your Baron Sneakers e-commerce platform will be live and ready for Ghana customers! 🚀
