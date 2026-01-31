import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import OpenAI from 'openai';
import fetch from 'node-fetch';
import path from 'path';
import { fileURLToPath } from 'url';

config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Identify object using GPT-4o-vision
app.post('/api/identify', async (req, res) => {
  try {
    const { image } = req.body;
    
    if (!image) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: `You are an expert at identifying electronic devices, appliances, and repairable items. 
          When shown an image, identify:
          1. The type of device/item
          2. The brand (if visible)
          3. The model number (if visible)
          4. Any identifying features
          
          Respond in JSON format:
          {
            "device_type": "string",
            "brand": "string or null",
            "model": "string or null",
            "description": "brief description",
            "search_terms": ["array", "of", "search", "terms"],
            "confidence": "high/medium/low"
          }`
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Identify this device/item and extract any model numbers or identifying information.'
            },
            {
              type: 'image_url',
              image_url: {
                url: image
              }
            }
          ]
        }
      ],
      max_tokens: 500
    });

    const content = response.choices[0].message.content;
    
    // Parse JSON from response
    let identification;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      identification = jsonMatch ? JSON.parse(jsonMatch[0]) : { raw: content };
    } catch {
      identification = { 
        device_type: 'Unknown',
        description: content,
        search_terms: content.split(' ').slice(0, 5)
      };
    }

    res.json({ success: true, identification });
  } catch (error) {
    console.error('Identification error:', error);
    res.status(500).json({ error: 'Failed to identify object', details: error.message });
  }
});

// Search iFixit guides
app.get('/api/ifixit/search', async (req, res) => {
  try {
    const { query } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'No search query provided' });
    }

    // iFixit API - public endpoint
    const response = await fetch(
      `https://www.ifixit.com/api/2.0/search/${encodeURIComponent(query)}?filter=guide&limit=10`
    );
    
    if (!response.ok) {
      throw new Error(`iFixit API error: ${response.status}`);
    }

    const data = await response.json();
    
    // Transform results
    const guides = data.results?.map(item => ({
      id: item.guideid,
      title: item.title,
      summary: item.summary || item.conclusion,
      url: item.url,
      image: item.image?.standard,
      difficulty: item.difficulty,
      category: item.category,
      type: item.type
    })) || [];

    res.json({ success: true, guides });
  } catch (error) {
    console.error('iFixit search error:', error);
    res.status(500).json({ error: 'Failed to search iFixit', details: error.message });
  }
});

// Get specific iFixit guide
app.get('/api/ifixit/guide/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const response = await fetch(`https://www.ifixit.com/api/2.0/guides/${id}`);
    
    if (!response.ok) {
      throw new Error(`iFixit API error: ${response.status}`);
    }

    const guide = await response.json();
    
    res.json({ success: true, guide });
  } catch (error) {
    console.error('iFixit guide error:', error);
    res.status(500).json({ error: 'Failed to fetch guide', details: error.message });
  }
});

// Search eBay for spare parts
app.get('/api/ebay/search', async (req, res) => {
  try {
    const { query, model } = req.query;
    
    if (!query) {
      return res.status(400).json({ error: 'No search query provided' });
    }

    const searchQuery = model ? `${query} ${model} parts` : `${query} parts replacement`;
    
    // eBay Browse API
    const appId = process.env.EBAY_APP_ID;
    
    if (!appId) {
      // Return mock data if no API key configured
      return res.json({
        success: true,
        parts: getMockEbayResults(searchQuery),
        note: 'Using mock data - configure EBAY_APP_ID for real results'
      });
    }

    // eBay Finding API (works with just App ID)
    const ebayUrl = `https://svcs.ebay.com/services/search/FindingService/v1?` +
      `OPERATION-NAME=findItemsByKeywords&` +
      `SERVICE-VERSION=1.0.0&` +
      `SECURITY-APPNAME=${appId}&` +
      `RESPONSE-DATA-FORMAT=JSON&` +
      `REST-PAYLOAD&` +
      `keywords=${encodeURIComponent(searchQuery)}&` +
      `paginationInput.entriesPerPage=20&` +
      `sortOrder=BestMatch`;

    const response = await fetch(ebayUrl);
    
    if (!response.ok) {
      throw new Error(`eBay API error: ${response.status}`);
    }

    const data = await response.json();
    
    const items = data.findItemsByKeywordsResponse?.[0]?.searchResult?.[0]?.item || [];
    
    const parts = items.map(item => ({
      id: item.itemId?.[0],
      title: item.title?.[0],
      price: {
        value: item.sellingStatus?.[0]?.currentPrice?.[0]?.__value__,
        currency: item.sellingStatus?.[0]?.currentPrice?.[0]?.['@currencyId']
      },
      image: item.galleryURL?.[0],
      url: item.viewItemURL?.[0],
      condition: item.condition?.[0]?.conditionDisplayName?.[0],
      location: item.location?.[0],
      shipping: item.shippingInfo?.[0]?.shippingServiceCost?.[0]?.__value__ || 'See listing'
    }));

    res.json({ success: true, parts });
  } catch (error) {
    console.error('eBay search error:', error);
    res.status(500).json({ error: 'Failed to search eBay', details: error.message });
  }
});

// Mock eBay results for demo
function getMockEbayResults(query) {
  return [
    {
      id: 'mock-1',
      title: `${query} - Replacement Part`,
      price: { value: '24.99', currency: 'USD' },
      image: 'https://via.placeholder.com/150',
      url: 'https://ebay.com',
      condition: 'New',
      location: 'United States',
      shipping: 'Free'
    },
    {
      id: 'mock-2',
      title: `${query} - OEM Component`,
      price: { value: '34.99', currency: 'USD' },
      image: 'https://via.placeholder.com/150',
      url: 'https://ebay.com',
      condition: 'New',
      location: 'United States',
      shipping: '5.99'
    },
    {
      id: 'mock-3',
      title: `${query} - Compatible Part`,
      price: { value: '19.99', currency: 'USD' },
      image: 'https://via.placeholder.com/150',
      url: 'https://ebay.com',
      condition: 'Refurbished',
      location: 'United States',
      shipping: 'Free'
    }
  ];
}

// Serve the PWA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🔧 Repair Finder PWA running at http://localhost:${PORT}`);
});
