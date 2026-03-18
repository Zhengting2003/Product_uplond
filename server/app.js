const express = require('express');
const multer = require('multer');
const xlsx = require('xlsx');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');
const fs = require('fs-extra');
const path = require('path');
const mime = require('mime-types');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Create upload directories
const uploadDirs = {
    excel: path.join(__dirname, 'uploads', 'excel'),
    images: path.join(__dirname, 'uploads', 'images')
};

Object.values(uploadDirs).forEach(dir => {
    fs.ensureDirSync(dir);
});

// Serve static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../public')));

// Configure multer for file upload
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.mimetype.includes('spreadsheet') || file.originalname.match(/\.(xlsx|xls)$/)) {
            cb(null, uploadDirs.excel);
        } else {
            cb(null, uploadDirs.images);
        }
    },
    filename: (req, file, cb) => {
        const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const fileFilter = (req, file, cb) => {
    if (file.mimetype.includes('spreadsheet') || 
        file.originalname.match(/\.(xlsx|xls)$/) ||
        file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type'), false);
    }
};

const upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Helper function to download image from URL
async function downloadImageFromUrl(imageUrl, productId) {
    try {
        const response = await axios({
            method: 'GET',
            url: imageUrl,
            responseType: 'arraybuffer',
            timeout: 10000
        });

        const contentType = response.headers['content-type'];
        const ext = mime.extension(contentType) || 'jpg';
        const filename = `${productId}_${uuidv4()}.${ext}`;
        const filepath = path.join(uploadDirs.images, filename);

        await fs.writeFile(filepath, response.data);
        
        return `/uploads/images/${filename}`;
    } catch (error) {
        console.error('Error downloading image:', error.message);
        return null;
    }
}

// Helper function to save base64 image
async function saveBase64Image(base64String, productId) {
    try {
        // Extract base64 data
        const matches = base64String.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        
        if (!matches || matches.length !== 3) {
            throw new Error('Invalid base64 string');
        }

        const imageBuffer = Buffer.from(matches[2], 'base64');
        const ext = matches[1].split('/')[1] || 'jpg';
        const filename = `${productId}_${uuidv4()}.${ext}`;
        const filepath = path.join(uploadDirs.images, filename);

        await fs.writeFile(filepath, imageBuffer);
        
        return `/uploads/images/${filename}`;
    } catch (error) {
        console.error('Error saving base64 image:', error.message);
        return null;
    }
}

// API Endpoint: Upload Excel file
app.post('/api/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Read Excel file
        const workbook = xlsx.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = xlsx.utils.sheet_to_json(worksheet);

        const products = [];
        const errors = [];

        // Process each row
        for (let [index, row] of data.entries()) {
            try {
                const productId = uuidv4().substring(0, 8);
                const product = {
                    id: productId,
                    name: row['Product Name'] || row['product_name'] || '',
                    description: row['Description'] || row['description'] || '',
                    price: parseFloat(row['Price'] || row['price'] || 0),
                    category: row['Category'] || row['category'] || '',
                    quantity: parseInt(row['Quantity'] || row['quantity'] || 0),
                    sku: row['SKU'] || row['sku'] || '',
                    brand: row['Brand'] || row['brand'] || ''
                };

                // Handle image
                const imageValue = row['Image URL'] || row['image_url'] || row['image'];
                if (imageValue) {
                    let imagePath = null;

                    // Check if it's a URL
                    if (typeof imageValue === 'string' && imageValue.match(/^https?:\/\//)) {
                        imagePath = await downloadImageFromUrl(imageValue, productId);
                    }
                    // Check if it's base64
                    else if (typeof imageValue === 'string' && imageValue.startsWith('data:image')) {
                        imagePath = await saveBase64Image(imageValue, productId);
                    }
                    // Assume it's a local file path (if you want to handle that)
                    else if (typeof imageValue === 'string' && fs.existsSync(imageValue)) {
                        const filename = `${productId}_${uuidv4()}${path.extname(imageValue)}`;
                        const destPath = path.join(uploadDirs.images, filename);
                        await fs.copy(imageValue, destPath);
                        imagePath = `/uploads/images/${filename}`;
                    }

                    product.image = imagePath;
                }

                // Validate required fields
                if (!product.name) {
                    errors.push(`Row ${index + 2}: Product name is required`);
                }

                products.push(product);

            } catch (error) {
                errors.push(`Row ${index + 2}: ${error.message}`);
            }
        }

        // Clean up uploaded Excel file
        await fs.remove(req.file.path);

        res.json({
            success: true,
            message: `Successfully processed ${products.length} products`,
            products: products,
            errors: errors,
            totalRows: data.length
        });

    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ 
            error: 'Failed to process Excel file',
            details: error.message 
        });
    }
});

// API Endpoint: Download template
app.get('/api/download-template', (req, res) => {
    try {
        // Create template data
        const templateData = [
            {
                'Product Name': 'Sample Laptop',
                'Description': 'High-performance laptop with 16GB RAM',
                'Price': 999.99,
                'Category': 'Electronics',
                'Quantity': 50,
                'SKU': 'LAP001',
                'Brand': 'TechBrand',
                'Image URL': 'https://example.com/laptop.jpg'
            },
            {
                'Product Name': 'Cotton T-Shirt',
                'Description': '100% cotton comfortable t-shirt',
                'Price': 19.99,
                'Category': 'Clothing',
                'Quantity': 200,
                'SKU': 'TSH001',
                'Brand': 'FashionBrand',
                'Image URL': 'https://example.com/tshirt.jpg'
            }
        ];

        // Create workbook and worksheet
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.json_to_sheet(templateData);

        // Set column widths
        const colWidths = [
            { wch: 20 }, // Product Name
            { wch: 30 }, // Description
            { wch: 10 }, // Price
            { wch: 15 }, // Category
            { wch: 10 }, // Quantity
            { wch: 15 }, // SKU
            { wch: 15 }, // Brand
            { wch: 40 }  // Image URL
        ];
        ws['!cols'] = colWidths;

        xlsx.utils.book_append_sheet(wb, ws, 'Products');

        // Write to buffer
        const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Disposition', 'attachment; filename=product_template.xlsx');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buffer);

    } catch (error) {
        console.error('Template download error:', error);
        res.status(500).json({ error: 'Failed to generate template' });
    }
});

// API Endpoint: Get all uploaded images
app.get('/api/images', async (req, res) => {
    try {
        const files = await fs.readdir(uploadDirs.images);
        const images = files.map(file => ({
            filename: file,
            url: `/uploads/images/${file}`,
            path: path.join(uploadDirs.images, file)
        }));
        res.json(images);
    } catch (error) {
        res.status(500).json({ error: 'Failed to list images' });
    }
});

// API Endpoint: Delete image
app.delete('/api/images/:filename', async (req, res) => {
    try {
        const filepath = path.join(uploadDirs.images, req.params.filename);
        await fs.remove(filepath);
        res.json({ success: true, message: 'Image deleted' });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete image' });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ 
        error: 'Something went wrong!',
        details: err.message 
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Upload directories created at:`, uploadDirs);
});