// Baron Sneakers API Layer - Real Backend Integration
class BaronAPI {
  constructor() {
    this.baseURL = window.location.origin + '/api';
    this.token = localStorage.getItem('baron_token');
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(this.token && { Authorization: `Bearer ${this.token}` }),
        ...options.headers
      },
      ...options
    };

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Request failed');
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  // Auth
  async login(email, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.token = data.token;
    localStorage.setItem('baron_token', this.token);
    return data;
  }

  async register(userData) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  }

  async logout() {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } finally {
      this.token = null;
      localStorage.removeItem('baron_token');
    }
  }

  // Admin Auth
  async adminLogin(email, password) {
    const data = await this.request('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.token = data.token;
    localStorage.setItem('baron_token', this.token);
    return data;
  }

  // Products
  async getProducts(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/products${query ? '?' + query : ''}`);
  }

  async getProduct(id) {
    return this.request(`/products/${id}`);
  }

  async createProduct(productData) {
    return this.request('/admin/products', {
      method: 'POST',
      body: JSON.stringify(productData)
    });
  }

  async updateProduct(id, productData) {
    return this.request(`/admin/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(productData)
    });
  }

  async deleteProduct(id) {
    return this.request(`/admin/products/${id}`, {
      method: 'DELETE'
    });
  }

  async uploadProductImages(id, files) {
    const formData = new FormData();
    files.forEach(file => formData.append('images', file));
    
    return this.request(`/admin/products/${id}/images`, {
      method: 'POST',
      headers: {}, // Let browser set multipart boundary
      body: formData
    });
  }

  // Orders
  async getOrders(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/admin/orders${query ? '?' + query : ''}`);
  }

  async createOrder(orderData) {
    return this.request('/orders', {
      method: 'POST',
      body: JSON.stringify(orderData)
    });
  }

  async updateOrderStatus(id, status) {
    return this.request(`/admin/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ order_status: status })
    });
  }

  // Settings
  async getSettings() {
    return this.request('/settings');
  }

  async updateSettings(settings) {
    return this.request('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings)
    });
  }

  // Wholesale
  async submitWholesaleApplication(applicationData) {
    return this.request('/wholesale/apply', {
      method: 'POST',
      body: JSON.stringify(applicationData)
    });
  }

  async getWholesaleApplications() {
    return this.request('/admin/wholesale');
  }

  async updateWholesaleApplication(id, status) {
    return this.request(`/admin/wholesale/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  }

  // Quick Add
  async parseWhatsAppMessage(message, rate, markup) {
    return this.request('/admin/quick-add/parse', {
      method: 'POST',
      body: JSON.stringify({ message, exchange_rate: rate, markup_pct: markup })
    });
  }

  async searchDuplicates(title, price) {
    return this.request('/admin/quick-add/duplicates', {
      method: 'POST',
      body: JSON.stringify({ title, price })
    });
  }

  // Payment
  async initiatePayment(paymentData) {
    return this.request('/payments/initialize', {
      method: 'POST',
      body: JSON.stringify(paymentData)
    });
  }

  async verifyPayment(reference) {
    return this.request('/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ reference })
    });
  }

  // Admin Stats
  async getAdminStats() {
    return this.request('/admin/stats');
  }
}

// Initialize API
const api = new BaronAPI();

// Export for global use
window.BaronAPI = api;
