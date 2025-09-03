const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fetch = globalThis.fetch;

const app = express();

// Middleware
app.use(cors());
app.use(bodyParser.json());

// MongoDB connection setup
const mongoURI = "mongodb://localhost:27017/mini_project"; // Update with your MongoDB connection string
mongoose.connect(mongoURI, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => {
        console.log('Connected to MongoDB');
    })
    .catch((err) => {
        console.error('Error connecting to MongoDB:', err);
        process.exit(1);
    });

// Define a schema for scanned data
const scannedDataSchema = new mongoose.Schema({
    name: { type: String, required: true },
    usn: { type: String, required: true },
    branch: { type: String, required: true },
    dob: { type: String, required: false },
    passout: { type: String, required: false },
    mobile_no: { type: String, required: true }
});

const ScannedData = mongoose.model('qr_data_db', scannedDataSchema);

// Define a schema for symptoms data
const symptomDataSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'ScannedData' },
    symptoms: [String],
    date: { type: Date, default: Date.now }
});

const SymptomData = mongoose.model('SymptomData', symptomDataSchema);

// Endpoint to save scanned data (QR Code)
app.post('/api/save-scanned-data', (req, res) => {
    const { qrData } = req.body; // Make sure qrData is part of the request body
    console.log('Received QR Data: ',  qrData);

    // Validate the data from the frontend
    if (!qrData || !qrData.name || !qrData.usn || !qrData.branch || !qrData.mobile_no) {
        return res.status(400).json({ message: 'Invalid QR Code data format' });
    }

    const scannedData = new ScannedData({
        name: qrData.name,
        usn: qrData.usn,
        branch: qrData.branch,
        dob: qrData.dob || null,
        passout: qrData.passout || null,
        mobile_no: qrData.mobile_no
    });

    scannedData.save()
        .then((result) => {
            console.log('QR Data saved successfully with User ID:', result._id); // Log the user ID
            res.status(200).json({ message: 'QR data saved successfully', userId: result._id });
        })
        .catch((err) => {
            console.error('Error saving data:', err);
            res.status(500).json({ message: 'Failed to save data' });
        });
});


const doctorSchema = new mongoose.Schema({
    name: { type: String, required: true },
    specialization: { type: String, required: true },
    availability: { type: String, required: true },
    contact: { type: String, required: true },
    roomNumber: { type: String, required: true },
    symptoms: [String] // Array of symptoms this doctor specializes in
});

const Doctor = mongoose.model('Doctor', doctorSchema);

async function seedDoctors() {
    const dummyDoctors = [
       
        {
            name: 'Dr. Ramesh Kumar',
            specialization: 'General Physician',
            availability: 'Monday to Friday, 10:00 AM to 5:00 PM',
            contact: '9876543210',
            roomNumber: '101',
            symptoms: ['Fever', 'Cough']
        },
        {
            name: 'Dr. Priya Sharma',
            specialization: 'ENT Specialist',
            availability: 'Monday to Saturday, 11:00 AM to 6:00 PM',
            contact: '8765432190',
            roomNumber: '205',
            symptoms: ['Sore Throat', 'Ear Pain']
        },
    ];

    try {
        await Doctor.deleteMany({});
        await Doctor.insertMany(dummyDoctors);
        console.log('Dummy doctor data seeded successfully!');
    } catch (error) {
        console.error('Error seeding doctor data:', error);
    }
}

seedDoctors().catch(console.error);


// Endpoint to save symptoms data
app.post('/api/save-symptoms', (req, res) => {
    const { userId, symptoms } = req.body;

    console.log('Received Symptoms Data:', { userId, symptoms });

    if (!userId || !Array.isArray(symptoms) || symptoms.length === 0) {
        return res.status(400).json({ message: 'Invalid data format or no symptoms selected' });
    }

    const symptomData = new SymptomData({
        userId: userId,  // Ensure that userId is passed correctly
        symptoms: symptoms
    });

    symptomData.save()
        .then((result) => {
            res.status(200).json({ message: 'Symptoms data saved successfully', symptomId: result._id });
        })
        .catch((err) => {
            console.error('Error saving symptoms data:', err);
            res.status(500).json({ message: 'Failed to save symptoms data' });
        });
});

// Endpoint to fetch the most recent user ID
app.get('/api/get-recent-user-id', (req, res) => {
    ScannedData.findOne().sort({ _id: -1 }).limit(1)
        .then((result) => {
            if (!result) {
                return res.status(404).json({ message: 'No users found.' });
            }
            res.status(200).json({ recentUserId: result._id });
        })
        .catch((err) => {
            console.error('Error fetching recent user ID:', err);
            res.status(500).json({ message: 'Failed to fetch recent user ID' });
        });
});

// Endpoint to fetch user scanned data by ID
app.get('/api/get-scanned-data/:userId', (req, res) => {
    const userId = req.params.userId;

    ScannedData.findById(userId)
        .then((result) => {
            if (!result) {
                return res.status(404).json({ message: 'No data found for this user.' });
            }
            res.status(200).json({ userData: result });
        })
        .catch((err) => {
            console.error('Error fetching scanned data:', err);
            res.status(500).json({ message: 'Failed to fetch data' });
        });
});


app.get('/api/get-scanned-data/:id', async (req, res) => {
    const userId = req.params.id;
    const user = await ScannedData.findById(userId);
    if (user) {
        res.json({ userData: user });
    } else {
        res.status(404).json({ message: 'User not found' });
    }
});

app.get('/api/get-symptoms/:id', async (req, res) => {
    const userId = req.params.id;
    const symptoms = await SymptomData.findOne({ userId });
    if (symptoms) {
        res.json({ symptomData: symptoms });
    } else {
        res.status(404).json({ message: 'Symptoms not found' });
    }
});


// endpoint for print.html
app.get('/print', (req, res) => {
    const filePath = path.join(__dirname, 'public', 'print.html');
    res.sendFile(filePath);
});

// 
app.get('/api/get-doctor-details', async (req, res) => {
    try {
        const { userId } = req.query;
        if (!userId) return res.status(400).send({ message: 'User ID is required' });

        // Fetch symptoms for the user
        const userSymptoms = await SymptomData.findOne({ userId });
        if (!userSymptoms || !userSymptoms.symptoms.length) {
            return res.status(404).send({ message: 'No symptoms found for this user' });
        }

        console.log('User Symptoms:', userSymptoms.symptoms);

        // Find doctors who can treat at least one of the user's symptoms
        const doctorDetails = await Doctor.find({ symptoms: { $in: userSymptoms.symptoms } });

        console.log('Matching Doctors:', doctorDetails);

        if (doctorDetails.length === 0) {
            return res.status(200).send({ doctors: [], message: 'No doctors found for the given symptoms' });
        }

        res.status(200).send({ doctors: doctorDetails });
    } catch (error) {
        console.error('Error fetching doctor details:', error);
        res.status(500).send({ message: 'Failed to fetch doctor details' });
    }
});


const SMTP2GO_API_KEY = 'api-687D6443E3E34E03889B3BA95BC5C995'; // Replace with your SMTP2GO API key
const SMTP2GO_API_URL = 'https://api.smtp2go.com/v3/email/send';

app.post('/api/send-email', async (req, res) => {
    const { userData, symptoms } = req.body;

    try {
        // Generate email body content
        const htmlBody = `
            <h1>Hello ${userData.name},</h1>
            <p>We have recorded your symptoms: ${symptoms.join(', ')}.</p>
            <p>Stay safe and take care!</p>
        `;

        // Request payload for SMTP2GO
        const payload = {
            api_key: SMTP2GO_API_KEY,
            to: [userData.email],
            sender: '3br22ai160@bitm.edu.in', // Replace with a verified email address
            subject: 'Your Recorded Data',
            text_body: `Hello ${userData.name}, we have recorded your symptoms: <h2>QR Data:</h2>
    <ul>
        <li><strong>Name:</strong> ${userData.name}</li>
        <li><strong>USN:</strong> ${userData.usn}</li>
        <li><strong>Branch:</strong> ${userData.branch}</li>
        <li><strong>DOB:</strong> ${userData.dob}</li>
        <li><strong>Passout Year:</strong> ${userData.passout}</li>
        <li><strong>Mobile Number:</strong> ${userData.mobile_no}</li>
    </ul> <br><br>
     ${symptoms.join(', ')}.`,
            html_body: htmlBody
        };

        // Send email using SMTP2GO
        const response = await fetch(SMTP2GO_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const textBody = `
    Hello ${userData.name},
    
    We have recorded the following details:

    QR Data:
    - Name: ${userData.name}
    - USN: ${userData.usn}
    - Branch: ${userData.branch}
    - DOB: ${userData.dob}
    - Passout Year: ${userData.passout}
    - Mobile Number: ${userData.mobile_no}
    
    Symptoms Data:
    - Symptoms: ${symptoms.join(', ')}

    Stay safe and take care!
`;

        const data = await response.json();

        if (data.error) {
            console.error('Error sending email:', data.error);
            return res.status(500).send({ message: 'Failed to send email' });
        }

        res.status(200).send({ message: 'Email sent successfully' });
    } catch (error) {
        console.error('Error:', error);
        res.status(500).send({ message: 'Error occurred while sending email' });
    }
});

// Start the server
const port = 3019;  // Specify the port
app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
