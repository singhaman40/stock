const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 3000;

// ===============================
// PATHS
// ===============================

const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");

const usersFile = path.join(DATA_DIR, "users.json");
const itemsFile = path.join(DATA_DIR, "items.json");
const claimsFile = path.join(DATA_DIR, "claims.json");
const notificationsFile = path.join(DATA_DIR, "notifications.json");

// ===============================
// CREATE DIRECTORIES
// ===============================

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR);
}

// ===============================
// CREATE JSON FILES
// ===============================

function createFileIfNotExists(file) {
    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, "[]");
    }
}

createFileIfNotExists(usersFile);
createFileIfNotExists(itemsFile);
createFileIfNotExists(claimsFile);
createFileIfNotExists(notificationsFile);

// ===============================
// MIDDLEWARE
// ===============================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));

// ===============================
// MULTER IMAGE UPLOAD
// ===============================

const storage = multer.diskStorage({

    destination: function (req, file, cb) {
        cb(null, UPLOAD_DIR);
    },

    filename: function (req, file, cb) {

        const uniqueName =
            Date.now() +
            "-" +
            Math.round(Math.random() * 100000) +
            path.extname(file.originalname);

        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: function (req, file, cb) {

        const allowed = [
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        ];

        const ext =
            path.extname(file.originalname).toLowerCase();

        if (allowed.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, JPEG, PNG and WEBP images are allowed"));
        }
    }
});

// ===============================
// JSON FUNCTIONS
// ===============================

function readData(file) {

    try {

        const data = fs.readFileSync(file, "utf8");

        return JSON.parse(data || "[]");

    } catch (error) {

        return [];
    }
}

function writeData(file, data) {

    fs.writeFileSync(
        file,
        JSON.stringify(data, null, 2)
    );
}

// ===============================
// ID GENERATOR
// ===============================

function getNextId(data) {

    if (data.length === 0) {
        return 1;
    }

    return Math.max(...data.map(x => Number(x.id))) + 1;
}

// ===============================
// HOME
// ===============================

app.get("/", (req, res) => {

    res.sendFile(
        path.join(__dirname, "public", "index.html")
    );

});

// ============================================================
// AUTHENTICATION
// ============================================================

// REGISTER

app.post("/api/register", (req, res) => {

    const {
        name,
        studentId,
        email,
        password,
        department
    } = req.body;

    if (
        !name ||
        !studentId ||
        !email ||
        !password ||
        !department
    ) {

        return res.status(400).json({
            success: false,
            message: "All fields are required"
        });
    }

    const users = readData(usersFile);

    const existingUser = users.find(
        user =>
            user.email.toLowerCase() ===
            email.toLowerCase()
    );

    if (existingUser) {

        return res.status(400).json({
            success: false,
            message: "Email already registered"
        });
    }

    const newUser = {

        id: getNextId(users),

        name,
        studentId,
        email,
        password,
        department,

        role: "student",

        createdAt: new Date().toISOString()
    };

    users.push(newUser);

    writeData(usersFile, users);

    res.json({

        success: true,

        message: "Registration successful",

        user: {
            id: newUser.id,
            name: newUser.name,
            studentId: newUser.studentId,
            email: newUser.email,
            department: newUser.department,
            role: newUser.role
        }
    });

});

// LOGIN

app.post("/api/login", (req, res) => {

    const {
        email,
        password
    } = req.body;

    const users = readData(usersFile);

    const user = users.find(
        u =>
            u.email.toLowerCase() ===
            email.toLowerCase() &&
            u.password === password
    );

    if (!user) {

        return res.status(401).json({

            success: false,

            message: "Invalid email or password"

        });
    }

    res.json({

        success: true,

        message: "Login successful",

        user: {
            id: user.id,
            name: user.name,
            studentId: user.studentId,
            email: user.email,
            department: user.department,
            role: user.role
        }
    });

});

// ============================================================
// ITEMS
// ============================================================

// GET ALL ITEMS

app.get("/api/items", (req, res) => {

    let items = readData(itemsFile);

    const {
        type,
        category,
        status,
        search
    } = req.query;

    if (type && type !== "all") {

        items = items.filter(
            item => item.type === type
        );
    }

    if (category && category !== "all") {

        items = items.filter(
            item => item.category === category
        );
    }

    if (status && status !== "all") {

        items = items.filter(
            item => item.status === status
        );
    }

    if (search) {

        const keyword =
            search.toLowerCase();

        items = items.filter(item =>

            item.itemName
                .toLowerCase()
                .includes(keyword)

            ||

            item.description
                .toLowerCase()
                .includes(keyword)

            ||

            item.location
                .toLowerCase()
                .includes(keyword)

            ||

            item.category
                .toLowerCase()
                .includes(keyword)

        );
    }

    items.sort(
        (a, b) =>
            new Date(b.createdAt) -
            new Date(a.createdAt)
    );

    res.json(items);

});

// GET SINGLE ITEM

app.get("/api/items/:id", (req, res) => {

    const items = readData(itemsFile);

    const item = items.find(
        x => x.id === Number(req.params.id)
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    res.json(item);
});

// ============================================================
// REPORT LOST / FOUND ITEM
// ============================================================

app.post(
    "/api/items",
    upload.single("image"),
    (req, res) => {

        const {

            userId,
            itemName,
            type,
            category,
            description,
            location,
            date,
            color,
            brand

        } = req.body;

        if (
            !userId ||
            !itemName ||
            !type ||
            !category ||
            !description ||
            !location ||
            !date
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "Please fill all required fields"

            });
        }

        const items = readData(itemsFile);

        const newItem = {

            id: getNextId(items),

            userId: Number(userId),

            itemName,

            type,

            category,

            description,

            location,

            date,

            color: color || "",

            brand: brand || "",

            image: req.file
                ? `/uploads/${req.file.filename}`
                : "",

            status:
                type === "lost"
                    ? "Searching"
                    : "Available",

            verified: false,

            createdAt:
                new Date().toISOString()

        };

        items.push(newItem);

        writeData(itemsFile, items);

        res.json({

            success: true,

            message:
                "Item reported successfully",

            item: newItem

        });

    }
);

// ============================================================
// DELETE ITEM
// ============================================================

app.delete("/api/items/:id", (req, res) => {

    let items = readData(itemsFile);

    const itemId = Number(req.params.id);

    const item = items.find(
        x => x.id === itemId
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    items = items.filter(
        x => x.id !== itemId
    );

    writeData(itemsFile, items);

    res.json({

        success: true,

        message: "Item deleted successfully"

    });

});

// ============================================================
// VERIFY ITEM
// ============================================================

app.put("/api/items/:id/verify", (req, res) => {

    const items = readData(itemsFile);

    const item = items.find(
        x => x.id === Number(req.params.id)
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    item.verified = true;

    writeData(itemsFile, items);

    res.json({

        success: true,

        message: "Item verified successfully",

        item

    });

});

// ============================================================
// ITEM STATUS
// ============================================================

app.put("/api/items/:id/status", (req, res) => {

    const {
        status
    } = req.body;

    const allowedStatuses = [

        "Searching",
        "Available",
        "Possible Match",
        "Claimed",
        "Returned",
        "Closed"

    ];

    if (!allowedStatuses.includes(status)) {

        return res.status(400).json({

            success: false,

            message: "Invalid status"

        });
    }

    const items = readData(itemsFile);

    const item = items.find(
        x => x.id === Number(req.params.id)
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    item.status = status;

    writeData(itemsFile, items);

    res.json({

        success: true,

        message: "Status updated",

        item

    });

});

// ============================================================
// MATCHING ALGORITHM
// ============================================================

function calculateMatch(lost, found) {

    let score = 0;

    // Item Name - 25%
    if (
        lost.itemName.toLowerCase() ===
        found.itemName.toLowerCase()
    ) {

        score += 25;

    } else if (

        lost.itemName
            .toLowerCase()
            .includes(
                found.itemName.toLowerCase()
            )

        ||

        found.itemName
            .toLowerCase()
            .includes(
                lost.itemName.toLowerCase()
            )

    ) {

        score += 15;
    }

    // Category - 20%
    if (
        lost.category === found.category
    ) {

        score += 20;
    }

    // Location - 20%
    if (
        lost.location.toLowerCase() ===
        found.location.toLowerCase()
    ) {

        score += 20;

    } else if (

        lost.location
            .toLowerCase()
            .includes(
                found.location.toLowerCase()
            )

        ||

        found.location
            .toLowerCase()
            .includes(
                lost.location.toLowerCase()
            )

    ) {

        score += 10;
    }

    // Color - 15%
    if (
        lost.color &&
        found.color &&
        lost.color.toLowerCase() ===
        found.color.toLowerCase()
    ) {

        score += 15;
    }

    // Brand - 10%
    if (
        lost.brand &&
        found.brand &&
        lost.brand.toLowerCase() ===
        found.brand.toLowerCase()
    ) {

        score += 10;
    }

    // Date - 10%
    const lostDate =
        new Date(lost.date);

    const foundDate =
        new Date(found.date);

    const difference =
        Math.abs(
            lostDate - foundDate
        ) /
        (1000 * 60 * 60 * 24);

    if (difference <= 2) {

        score += 10;

    } else if (difference <= 7) {

        score += 5;
    }

    return score;
}

// GET MATCHES

app.get("/api/matches/:itemId", (req, res) => {

    const items = readData(itemsFile);

    const item = items.find(
        x => x.id === Number(req.params.itemId)
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    const oppositeType =
        item.type === "lost"
            ? "found"
            : "lost";

    const matches = items

        .filter(
            x =>
                x.type === oppositeType &&
                x.status !== "Returned"
        )

        .map(other => ({

            item: other,

            score:
                calculateMatch(
                    item,
                    other
                )

        }))

        .filter(
            x => x.score >= 40
        )

        .sort(
            (a, b) =>
                b.score - a.score
        );

    res.json(matches);

});

// ============================================================
// CLAIM SYSTEM
// ============================================================

// CREATE CLAIM

app.post("/api/claims", (req, res) => {

    const {
        itemId,
        userId,
        message
    } = req.body;

    if (!itemId || !userId || !message) {

        return res.status(400).json({

            success: false,

            message:
                "Claim details are required"

        });
    }

    const items = readData(itemsFile);

    const item = items.find(
        x => x.id === Number(itemId)
    );

    if (!item) {

        return res.status(404).json({

            success: false,
            message: "Item not found"

        });
    }

    const claims = readData(claimsFile);

    const existing = claims.find(

        claim =>
            claim.itemId === Number(itemId) &&
            claim.userId === Number(userId) &&
            claim.status === "Pending"

    );

    if (existing) {

        return res.status(400).json({

            success: false,

            message:
                "You already have a pending claim"

        });
    }

    const claim = {

        id: getNextId(claims),

        itemId: Number(itemId),

        userId: Number(userId),

        message,

        status: "Pending",

        createdAt:
            new Date().toISOString()

    };

    claims.push(claim);

    writeData(claimsFile, claims);

    res.json({

        success: true,

        message:
            "Claim request submitted",

        claim

    });

});

// GET CLAIMS

app.get("/api/claims", (req, res) => {

    const claims = readData(claimsFile);

    const users = readData(usersFile);
    const items = readData(itemsFile);

    const result = claims.map(claim => {

        const user = users.find(
            u => u.id === claim.userId
        );

        const item = items.find(
            i => i.id === claim.itemId
        );

        return {

            ...claim,

            userName:
                user?.name || "Unknown",

            userEmail:
                user?.email || "",

            itemName:
                item?.itemName || "Unknown"

        };

    });

    res.json(result);

});

// APPROVE / REJECT CLAIM

app.put("/api/claims/:id", (req, res) => {

    const {
        status
    } = req.body;

    if (
        status !== "Approved" &&
        status !== "Rejected"
    ) {

        return res.status(400).json({

            success: false,

            message:
                "Invalid claim status"

        });
    }

    const claims = readData(claimsFile);

    const claim = claims.find(
        x => x.id === Number(req.params.id)
    );

    if (!claim) {

        return res.status(404).json({

            success: false,
            message: "Claim not found"

        });
    }

    claim.status = status;

    writeData(claimsFile, claims);

    // If approved, mark item as claimed
    if (status === "Approved") {

        const items = readData(itemsFile);

        const item = items.find(
            x => x.id === claim.itemId
        );

        if (item) {

            item.status = "Claimed";

            writeData(itemsFile, items);
        }
    }

    // Notification

    const notifications =
        readData(notificationsFile);

    notifications.push({

        id: getNextId(notifications),

        userId: claim.userId,

        message:
            `Your claim has been ${status.toLowerCase()}.`,

        read: false,

        createdAt:
            new Date().toISOString()

    });

    writeData(
        notificationsFile,
        notifications
    );

    res.json({

        success: true,

        message:
            `Claim ${status.toLowerCase()}`

    });

});

// ============================================================
// NOTIFICATIONS
// ============================================================

app.get(
    "/api/notifications/:userId",
    (req, res) => {

        const notifications =
            readData(notificationsFile);

        const result =
            notifications.filter(
                n =>
                    n.userId ===
                    Number(req.params.userId)
            );

        res.json(result);
    }
);

// ============================================================
// DASHBOARD STATISTICS
// ============================================================

app.get("/api/dashboard", (req, res) => {

    const users = readData(usersFile);
    const items = readData(itemsFile);
    const claims = readData(claimsFile);

    res.json({

        totalUsers:
            users.length,

        totalItems:
            items.length,

        lostItems:
            items.filter(
                x => x.type === "lost"
            ).length,

        foundItems:
            items.filter(
                x => x.type === "found"
            ).length,

        returnedItems:
            items.filter(
                x => x.status === "Returned"
            ).length,

        pendingClaims:
            claims.filter(
                x => x.status === "Pending"
            ).length,

        approvedClaims:
            claims.filter(
                x => x.status === "Approved"
            ).length

    });

});

// ============================================================
// ERROR HANDLER
// ============================================================

app.use((err, req, res, next) => {

    console.error(err);

    res.status(500).json({

        success: false,

        message:
            err.message ||
            "Something went wrong"

    });

});

// ============================================================
// START SERVER
// ============================================================

app.listen(PORT, () => {

    console.log(
        `Server running at http://localhost:${PORT}`
    );

});