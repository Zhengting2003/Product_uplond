class ProductUploader {
    constructor() {
        this.API_BASE_URL = 'http://localhost:5000/api';
        this.currentFile = null;
        this.uploadedProducts = [];
        
        this.initElements();
        this.initEventListeners();
    }

    initElements() {
        // Upload elements
        this.uploadArea = document.getElementById('uploadArea');
        this.fileInput = document.getElementById('fileInput');
        this.browseBtn = document.getElementById('browseBtn');
        this.fileList = document.getElementById('fileList');
        
        // Progress elements
        this.progressCard = document.getElementById('progressCard');
        this.progressFill = document.getElementById('progressFill');
        this.progressStatus = document.getElementById('progressStatus');
        
        // Preview elements
        this.previewSection = document.getElementById('previewSection');
        this.productsGrid = document.getElementById('productsGrid');
        this.productCount = document.getElementById('productCount');
        this.totalValue = document.getElementById('totalValue');
        this.totalItems = document.getElementById('totalItems');
        
        // Error elements
        this.errorSection = document.getElementById('errorSection');
        this.errorList = document.getElementById('errorList');
        
        // Action buttons
        this.actionButtons = document.getElementById('actionButtons');
        
        // Toast
        this.toast = document.getElementById('toast');
        
        // Buttons
        this.downloadBtn = document.getElementById('downloadTemplate');
        this.confirmBtn = document.getElementById('confirmUpload');
        this.cancelBtn = document.getElementById('cancelUpload');
    }

    initEventListeners() {
        // Download template
        this.downloadBtn?.addEventListener('click', () => this.downloadTemplate());
        
        // File upload events
        this.browseBtn?.addEventListener('click', () => this.fileInput.click());
        this.fileInput?.addEventListener('change', (e) => this.handleFileSelect(e.target.files[0]));
        
        // Drag and drop
        this.uploadArea?.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.uploadArea.classList.add('dragover');
        });
        
        this.uploadArea?.addEventListener('dragleave', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('dragover');
        });
        
        this.uploadArea?.addEventListener('drop', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('dragover');
            this.handleFileSelect(e.dataTransfer.files[0]);
        });
        
        // Action buttons
        this.confirmBtn?.addEventListener('click', () => this.confirmUpload());
        this.cancelBtn?.addEventListener('click', () => this.cancelUpload());
    }

    async downloadTemplate() {
        try {
            window.location.href = `${this.API_BASE_URL}/download-template`;
            this.showToast('Template downloaded successfully!', 'success');
        } catch (error) {
            this.showToast('Failed to download template', 'error');
        }
    }

    async handleFileSelect(file) {
        if (!file) return;

        // Validate file type
        const validTypes = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'];
        if (!validTypes.includes(file.type) && !file.name.match(/\.(xlsx|xls)$/)) {
            this.showToast('Please upload a valid Excel file (.xlsx or .xls)', 'error');
            return;
        }

        // Validate file size (50MB)
        if (file.size > 50 * 1024 * 1024) {
            this.showToast('File size must be less than 50MB', 'error');
            return;
        }

        this.currentFile = file;
        this.displayFileInfo(file);
        await this.uploadFile(file);
    }

    displayFileInfo(file) {
        const fileSize = (file.size / 1024 / 1024).toFixed(2);
        this.fileList.innerHTML = `
            <div class="file-item">
                <div class="file-info">
                    <i class="fas fa-file-excel" style="color: #4361ee;"></i>
                    <span class="file-name">${file.name}</span>
                    <span class="file-size">${fileSize} MB</span>
                </div>
                <span class="remove-file" onclick="uploader.removeFile()">
                    <i class="fas fa-times"></i>
                </span>
            </div>
        `;
    }

    removeFile() {
        this.currentFile = null;
        this.fileInput.value = '';
        this.fileList.innerHTML = '';
        this.previewSection.style.display = 'none';
        this.errorSection.style.display = 'none';
        this.actionButtons.style.display = 'none';
        this.progressCard.style.display = 'none';
    }

    async uploadFile(file) {
        const formData = new FormData();
        formData.append('file', file);

        // Show progress
        this.progressCard.style.display = 'block';
        this.progressFill.style.width = '0%';
        this.progressStatus.textContent = 'Uploading file...';

        try {
            const xhr = new XMLHttpRequest();
            
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const percent = (e.loaded / e.total) * 50; // First 50% for upload
                    this.progressFill.style.width = percent + '%';
                }
            });

            xhr.addEventListener('load', () => {
                if (xhr.status === 200) {
                    const data = JSON.parse(xhr.responseText);
                    this.progressFill.style.width = '100%';
                    this.progressStatus.textContent = 'Processing complete!';
                    
                    setTimeout(() => {
                        this.progressCard.style.display = 'none';
                        this.handleUploadResponse(data);
                    }, 500);
                } else {
                    this.handleUploadError(xhr.responseText);
                }
            });

            xhr.open('POST', `${this.API_BASE_URL}/upload-excel`, true);
            xhr.send(formData);

            // Simulate processing progress
            let progress = 50;
            const interval = setInterval(() => {
                if (progress < 90) {
                    progress += Math.random() * 10;
                    this.progressFill.style.width = progress + '%';
                    this.progressStatus.textContent = 'Processing Excel data...';
                }
            }, 200);

            xhr.addEventListener('loadend', () => clearInterval(interval));

        } catch (error) {
            this.handleUploadError(error.message);
        }
    }

    handleUploadResponse(data) {
        if (data.success) {
            this.uploadedProducts = data.products;
            this.displayProducts(data.products);
            this.updateSummary(data.products);
            
            if (data.errors && data.errors.length > 0) {
                this.displayErrors(data.errors);
            } else {
                this.errorSection.style.display = 'none';
            }
            
            this.previewSection.style.display = 'block';
            this.actionButtons.style.display = 'flex';
            this.productCount.textContent = `${data.products.length} products`;
            
            this.showToast(data.message, 'success');
        } else {
            this.showToast('Failed to process file', 'error');
        }
    }

    handleUploadError(error) {
        this.progressCard.style.display = 'none';
        this.showToast('Upload failed: ' + error, 'error');
        console.error('Upload error:', error);
    }

    displayProducts(products) {
        this.productsGrid.innerHTML = '';

        products.forEach(product => {
            const card = document.createElement('div');
            card.className = 'product-card';

            const imageHtml = product.image 
                ? `<img src="${product.image}" alt="${product.name}" class="product-image" onerror="this.src='https://via.placeholder.com/300?text=No+Image'">`
                : `<img src="https://via.placeholder.com/300?text=No+Image" alt="No image" class="product-image">`;

            card.innerHTML = `
                <div class="product-image-container">
                    ${imageHtml}
                </div>
                <div class="product-details">
                    <div class="product-name">${this.escapeHtml(product.name)}</div>
                    <div class="product-description">${this.escapeHtml(product.description.substring(0, 60))}${product.description.length > 60 ? '...' : ''}</div>
                    <div class="product-price">$${product.price.toFixed(2)}</div>
                    <div class="product-meta">
                        <span><i class="fas fa-tag"></i> ${this.escapeHtml(product.category)}</span>
                        <span><i class="fas fa-box"></i> Stock: ${product.quantity}</span>
                    </div>
                    ${product.sku ? `<div class="product-meta"><span><i class="fas fa-barcode"></i> SKU: ${product.sku}</span></div>` : ''}
                </div>
            `;

            this.productsGrid.appendChild(card);
        });
    }

    updateSummary(products) {
        const totalValue = products.reduce((sum, p) => sum + (p.price * p.quantity), 0);
        const totalItems = products.reduce((sum, p) => sum + p.quantity, 0);

        this.totalValue.text = `$${totalValue.toFixed(2)}`;
        this.totalItems.text = totalItems.toString();
    }

    displayErrors(errors) {
        this.errorSection.style.display = 'block';
        this.errorList.innerHTML = '';

        errors.forEach(error => {
            const errorItem = document.createElement('div');
            errorItem.className = 'error-item';
            errorItem.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${this.escapeHtml(error)}`;
            this.errorList.appendChild(errorItem);
        });
    }

    async confirmUpload() {
        try {
            // Here you would send the confirmed products to your database
            this.showToast('Products uploaded successfully!', 'success');
            
            // Simulate API call
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            this.removeFile();
        } catch (error) {
            this.showToast('Failed to confirm upload', 'error');
        }
    }

    cancelUpload() {
        if (confirm('Are you sure you want to cancel? All uploaded data will be lost.')) {
            this.removeFile();
            this.showToast('Upload cancelled', 'info');
        }
    }

    showToast(message, type = 'info') {
        this.toast.textContent = message;
        this.toast.className = `toast show ${type}`;
        
        setTimeout(() => {
            this.toast.classList.remove('show');
        }, 3000);
    }

    escapeHtml(unsafe) {
        if (!unsafe) return '';
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
}

// Initialize the uploader
const uploader = new ProductUploader();

// Make removeFile globally accessible
window.uploader = uploader;