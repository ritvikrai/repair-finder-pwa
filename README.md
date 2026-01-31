# 🔧 Repair Finder PWA

A Progressive Web App that uses your camera to identify objects via GPT-4o-vision, searches iFixit for repair guides, and cross-references eBay for spare parts.

## Features

- 📷 **Camera-based Object Identification** - Use your device camera or upload photos to identify devices
- 🤖 **AI-Powered Recognition** - GPT-4o-vision identifies device type, brand, and model number
- 📖 **iFixit Integration** - Automatically searches for relevant repair guides
- 🛒 **eBay Parts Search** - Finds spare parts matching your device model
- 📱 **PWA Support** - Install on your device for offline access
- 🌙 **Dark Mode UI** - Easy on the eyes

## Setup

### Prerequisites

- Node.js 18+ 
- OpenAI API key (for GPT-4o-vision)
- eBay Developer API credentials (optional, for real parts search)

### Installation

1. Clone or download this project

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file from the example:
   ```bash
   cp .env.example .env
   ```

4. Add your API keys to `.env`:
   ```env
   OPENAI_API_KEY=your_openai_api_key_here
   EBAY_APP_ID=your_ebay_app_id_here
   ```

5. Start the server:
   ```bash
   npm start
   ```

6. Open http://localhost:3000 in your browser

### Getting API Keys

#### OpenAI API Key
1. Go to [OpenAI Platform](https://platform.openai.com/api-keys)
2. Create a new API key
3. Add it to your `.env` file

#### eBay API Credentials
1. Go to [eBay Developer Program](https://developer.ebay.com/)
2. Create a developer account
3. Create an application to get your App ID
4. Add it to your `.env` file

> **Note:** The app works without eBay credentials - it will show mock data for parts searches.

## Usage

1. **Capture or Upload** - Point your camera at a device and capture, or upload an existing photo
2. **Identify** - Click "Identify Object" to analyze with AI
3. **Browse Results** - View identified device info, repair guides, and spare parts
4. **Get Help** - Click on any guide for step-by-step repair instructions

## API Endpoints

- `POST /api/identify` - Identify an object from a base64 image
- `GET /api/ifixit/search?query=...` - Search iFixit guides
- `GET /api/ifixit/guide/:id` - Get specific guide details
- `GET /api/ebay/search?query=...&model=...` - Search eBay for parts

## Tech Stack

- **Frontend:** Vanilla JS, CSS3 (no frameworks)
- **Backend:** Node.js, Express
- **APIs:** OpenAI GPT-4o, iFixit API, eBay Finding API
- **PWA:** Service Worker, Web App Manifest

## Project Structure

```
repair-finder-pwa/
├── public/
│   ├── index.html      # Main HTML
│   ├── styles.css      # Styles
│   ├── app.js          # Frontend JS
│   ├── sw.js           # Service Worker
│   ├── manifest.json   # PWA Manifest
│   └── icons/          # App icons
├── server.js           # Express server
├── package.json
├── .env.example
└── README.md
```

## License

MIT
