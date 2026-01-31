// Repair Finder PWA - Main Application

class RepairFinderApp {
  constructor() {
    this.currentImage = null;
    this.currentIdentification = null;
    this.stream = null;
    this.deferredPrompt = null;
    
    this.init();
  }

  async init() {
    this.cacheElements();
    this.bindEvents();
    await this.setupCamera();
    this.registerServiceWorker();
    this.handleInstallPrompt();
    this.checkOnlineStatus();
  }

  cacheElements() {
    // Camera elements
    this.cameraPreview = document.getElementById('cameraPreview');
    this.captureCanvas = document.getElementById('captureCanvas');
    this.capturedPreview = document.getElementById('capturedPreview');
    this.capturedImage = document.getElementById('capturedImage');
    this.captureBtn = document.getElementById('captureBtn');
    this.retakeBtn = document.getElementById('retakeBtn');
    this.fileInput = document.getElementById('fileInput');
    this.identifyBtn = document.getElementById('identifyBtn');

    // Sections
    this.cameraSection = document.getElementById('cameraSection');
    this.loadingSection = document.getElementById('loadingSection');
    this.resultsSection = document.getElementById('resultsSection');
    this.loadingText = document.getElementById('loadingText');

    // Results elements
    this.identificationDetails = document.getElementById('identificationDetails');
    this.guidesList = document.getElementById('guidesList');
    this.partsList = document.getElementById('partsList');
    this.newScanBtn = document.getElementById('newScanBtn');

    // Tabs
    this.tabs = document.querySelectorAll('.tab');
    this.tabContents = document.querySelectorAll('.tab-content');

    // Modal
    this.guideModal = document.getElementById('guideModal');
    this.guideDetail = document.getElementById('guideDetail');
    this.closeModal = document.getElementById('closeModal');

    // Other
    this.installBtn = document.getElementById('installBtn');
    this.offlineBanner = document.getElementById('offlineBanner');
  }

  bindEvents() {
    // Camera controls
    this.captureBtn.addEventListener('click', () => this.captureImage());
    this.retakeBtn.addEventListener('click', () => this.retakeImage());
    this.fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
    this.identifyBtn.addEventListener('click', () => this.identifyObject());
    this.newScanBtn.addEventListener('click', () => this.resetToCamera());

    // Tabs
    this.tabs.forEach(tab => {
      tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
    });

    // Modal
    this.closeModal.addEventListener('click', () => this.hideModal());
    this.guideModal.addEventListener('click', (e) => {
      if (e.target === this.guideModal) this.hideModal();
    });

    // Install button
    this.installBtn.addEventListener('click', () => this.installPWA());

    // Online/offline events
    window.addEventListener('online', () => this.updateOnlineStatus(true));
    window.addEventListener('offline', () => this.updateOnlineStatus(false));
  }

  async setupCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
      this.cameraPreview.srcObject = this.stream;
    } catch (error) {
      console.error('Camera access error:', error);
      // Show file upload as fallback
      this.captureBtn.textContent = '📁 Upload Image';
      this.captureBtn.addEventListener('click', () => this.fileInput.click(), { once: true });
    }
  }

  captureImage() {
    if (!this.stream) {
      this.fileInput.click();
      return;
    }

    const video = this.cameraPreview;
    const canvas = this.captureCanvas;
    
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    
    this.currentImage = canvas.toDataURL('image/jpeg', 0.8);
    this.showCapturedImage();
  }

  handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      this.currentImage = e.target.result;
      this.showCapturedImage();
    };
    reader.readAsDataURL(file);
  }

  showCapturedImage() {
    this.capturedImage.src = this.currentImage;
    this.capturedPreview.classList.remove('hidden');
    this.cameraPreview.classList.add('hidden');
    this.identifyBtn.classList.remove('hidden');
  }

  retakeImage() {
    this.currentImage = null;
    this.capturedPreview.classList.add('hidden');
    this.cameraPreview.classList.remove('hidden');
    this.identifyBtn.classList.add('hidden');
    this.fileInput.value = '';
  }

  async identifyObject() {
    this.showLoading('Analyzing image with AI...');

    try {
      // Step 1: Identify the object
      const identifyResponse = await fetch('/api/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: this.currentImage })
      });

      if (!identifyResponse.ok) {
        throw new Error('Failed to identify object');
      }

      const identifyData = await identifyResponse.json();
      this.currentIdentification = identifyData.identification;
      
      // Step 2: Search for guides and parts
      this.setLoadingText('Searching repair guides...');
      const searchTerms = this.buildSearchQuery();
      
      const [guidesData, partsData] = await Promise.all([
        this.searchGuides(searchTerms),
        this.searchParts(searchTerms)
      ]);

      // Display results
      this.displayResults(guidesData, partsData);
      
    } catch (error) {
      console.error('Error:', error);
      alert('Failed to identify object. Please try again.');
      this.showCamera();
    }
  }

  buildSearchQuery() {
    const id = this.currentIdentification;
    const terms = [];
    
    if (id.brand) terms.push(id.brand);
    if (id.model) terms.push(id.model);
    if (id.device_type) terms.push(id.device_type);
    if (id.search_terms) terms.push(...id.search_terms);
    
    return [...new Set(terms)].join(' ');
  }

  async searchGuides(query) {
    try {
      const response = await fetch(`/api/ifixit/search?query=${encodeURIComponent(query)}`);
      if (!response.ok) throw new Error('Guide search failed');
      return await response.json();
    } catch (error) {
      console.error('Guide search error:', error);
      return { guides: [] };
    }
  }

  async searchParts(query) {
    try {
      const model = this.currentIdentification?.model || '';
      const response = await fetch(
        `/api/ebay/search?query=${encodeURIComponent(query)}&model=${encodeURIComponent(model)}`
      );
      if (!response.ok) throw new Error('Parts search failed');
      return await response.json();
    } catch (error) {
      console.error('Parts search error:', error);
      return { parts: [] };
    }
  }

  displayResults(guidesData, partsData) {
    // Show identification
    this.renderIdentification();
    
    // Render guides
    this.renderGuides(guidesData.guides || []);
    
    // Render parts
    this.renderParts(partsData.parts || []);
    
    // Show results section
    this.showResults();
  }

  renderIdentification() {
    const id = this.currentIdentification;
    
    const confidenceClass = `confidence-${(id.confidence || 'medium').toLowerCase()}`;
    
    this.identificationDetails.innerHTML = `
      <div class="identification-details">
        <div class="detail-row">
          <span class="detail-label">Device Type</span>
          <span class="detail-value">${id.device_type || 'Unknown'}</span>
        </div>
        ${id.brand ? `
          <div class="detail-row">
            <span class="detail-label">Brand</span>
            <span class="detail-value">${id.brand}</span>
          </div>
        ` : ''}
        ${id.model ? `
          <div class="detail-row">
            <span class="detail-label">Model</span>
            <span class="detail-value">${id.model}</span>
          </div>
        ` : ''}
        <div class="detail-row">
          <span class="detail-label">Description</span>
          <span class="detail-value">${id.description || '-'}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Confidence</span>
          <span class="confidence-badge ${confidenceClass}">${id.confidence || 'Medium'}</span>
        </div>
      </div>
    `;
  }

  renderGuides(guides) {
    if (guides.length === 0) {
      this.guidesList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📖</div>
          <p>No repair guides found for this device.</p>
          <p>Try searching on <a href="https://www.ifixit.com" target="_blank" rel="noopener">iFixit.com</a></p>
        </div>
      `;
      return;
    }

    this.guidesList.innerHTML = guides.map(guide => `
      <div class="guide-card" data-guide-id="${guide.id}">
        ${guide.image ? `<img src="${guide.image}" alt="${guide.title}" class="guide-image" loading="lazy">` : ''}
        <div class="guide-info">
          <h3 class="guide-title">${guide.title}</h3>
          <div class="guide-meta">
            ${guide.difficulty ? `
              <span class="difficulty-badge difficulty-${guide.difficulty.toLowerCase()}">${guide.difficulty}</span>
            ` : ''}
            ${guide.category ? `<span>${guide.category}</span>` : ''}
          </div>
        </div>
      </div>
    `).join('');

    // Add click handlers for guides
    this.guidesList.querySelectorAll('.guide-card').forEach(card => {
      card.addEventListener('click', () => {
        const guideId = card.dataset.guideId;
        if (guideId) this.showGuideDetail(guideId);
      });
    });
  }

  renderParts(parts) {
    if (parts.length === 0) {
      this.partsList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🛒</div>
          <p>No spare parts found.</p>
          <p>Try searching on <a href="https://www.ebay.com" target="_blank" rel="noopener">eBay.com</a></p>
        </div>
      `;
      return;
    }

    this.partsList.innerHTML = parts.map(part => `
      <a href="${part.url}" target="_blank" rel="noopener" class="part-card">
        ${part.image ? `<img src="${part.image}" alt="${part.title}" class="part-image" loading="lazy">` : ''}
        <div class="part-info">
          <h3 class="part-title">${part.title}</h3>
          <div class="part-price">$${part.price?.value || 'N/A'}</div>
          <div class="part-condition">${part.condition || 'Unknown condition'}</div>
          <div class="part-shipping">
            ${part.shipping === 'Free' ? '✓ Free shipping' : `Shipping: $${part.shipping}`}
          </div>
        </div>
      </a>
    `).join('');
  }

  async showGuideDetail(guideId) {
    this.setLoadingText('Loading guide...');
    this.guideModal.classList.remove('hidden');
    this.guideDetail.innerHTML = '<div class="loader" style="margin: 2rem auto;"></div>';

    try {
      const response = await fetch(`/api/ifixit/guide/${guideId}`);
      if (!response.ok) throw new Error('Failed to fetch guide');
      
      const data = await response.json();
      const guide = data.guide;

      this.guideDetail.innerHTML = `
        <div class="guide-detail-header">
          <h2 class="guide-detail-title">${guide.title}</h2>
          ${guide.difficulty ? `
            <span class="difficulty-badge difficulty-${guide.difficulty.toLowerCase()}">${guide.difficulty}</span>
          ` : ''}
          ${guide.time_required ? `<p>⏱️ ${guide.time_required}</p>` : ''}
        </div>
        
        ${guide.introduction_rendered ? `
          <div class="guide-intro">
            ${guide.introduction_rendered}
          </div>
        ` : ''}
        
        ${guide.steps?.length ? `
          <h3>Steps</h3>
          <div class="guide-steps">
            ${guide.steps.map((step, index) => `
              <div class="step-card">
                <div class="step-number">${index + 1}</div>
                <div class="step-text">
                  ${step.lines?.map(line => line.text_rendered || line.text).join('<br>') || ''}
                </div>
                ${step.media?.data?.length ? `
                  <div class="step-images">
                    ${step.media.data.map(img => `
                      <img src="${img.standard || img.thumbnail}" alt="Step ${index + 1}" class="step-image" loading="lazy">
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        ` : ''}
        
        <a href="${guide.url}" target="_blank" rel="noopener" class="btn btn-primary" style="width: 100%; margin-top: 1rem;">
          View Full Guide on iFixit
        </a>
      `;
    } catch (error) {
      console.error('Error fetching guide:', error);
      this.guideDetail.innerHTML = `
        <div class="empty-state">
          <p>Failed to load guide details.</p>
        </div>
      `;
    }
  }

  hideModal() {
    this.guideModal.classList.add('hidden');
  }

  switchTab(tabName) {
    this.tabs.forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    this.tabContents.forEach(content => {
      content.classList.toggle('active', content.id === `${tabName}Tab`);
    });
  }

  // UI State Management
  showLoading(text = 'Loading...') {
    this.cameraSection.classList.add('hidden');
    this.resultsSection.classList.add('hidden');
    this.loadingSection.classList.remove('hidden');
    this.loadingText.textContent = text;
  }

  setLoadingText(text) {
    this.loadingText.textContent = text;
  }

  showCamera() {
    this.loadingSection.classList.add('hidden');
    this.resultsSection.classList.add('hidden');
    this.cameraSection.classList.remove('hidden');
  }

  showResults() {
    this.loadingSection.classList.add('hidden');
    this.cameraSection.classList.add('hidden');
    this.resultsSection.classList.remove('hidden');
  }

  resetToCamera() {
    this.currentImage = null;
    this.currentIdentification = null;
    this.retakeImage();
    this.showCamera();
  }

  // PWA Features
  async registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('Service Worker registered:', registration.scope);
      } catch (error) {
        console.error('Service Worker registration failed:', error);
      }
    }
  }

  handleInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.installBtn.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      this.installBtn.classList.add('hidden');
      this.deferredPrompt = null;
    });
  }

  async installPWA() {
    if (!this.deferredPrompt) return;
    
    this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      console.log('PWA installed');
    }
    
    this.deferredPrompt = null;
    this.installBtn.classList.add('hidden');
  }

  checkOnlineStatus() {
    this.updateOnlineStatus(navigator.onLine);
  }

  updateOnlineStatus(isOnline) {
    this.offlineBanner.classList.toggle('hidden', isOnline);
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.app = new RepairFinderApp();
});
