// Fichier : server.js

// 1. Importer les bibliothèques
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

// 2. Initialiser le serveur
const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// 3. Servir les fichiers du jeu (client)
app.use(express.static(__dirname));

// --- TOUTE LA LOGIQUE DE JEU EST MAINTENANT SUR LE SERVEUR ---

// --- CONSTANTES DU JEU ---
const mapWidth = 5000;
const mapHeight = 5000;
const basePlayerSpeed = 3; 
const projectileSpeed = basePlayerSpeed * 2;
const playerRadius = 6;
const trailWidth = 4;
const maxTrailPixels = 20000; 

// --- VARIABLES D'ÉTAT DU SERVEUR ---
let players = {}; // Objet pour stocker tous les joueurs
let triangles = [];
let squares = [];
let hexagons = [];
let projectiles = [];

const MAX_TRIANGLES = 4;
const MAX_SQUARES = 4;
const MAX_HEXAGONS = 3;

// --- FONCTIONS DE VÉRIFICATION ---
function isPositionSafe(x, y, margin) {
    // Vérifie la proximité des joueurs
    for (const id in players) {
        const player = players[id];
        const dxPlayer = player.x - x;
        const dyPlayer = player.y - y;
        if (Math.sqrt(dxPlayer * dxPlayer + dyPlayer * dyPlayer) < margin * 2) {
            return false;
        }
        
        // Vérifie la proximité de leur trace
        for (const segment of player.trail) {
            const dx = segment.x - x;
            const dy = segment.y - y;
            if (Math.sqrt(dx * dx + dy * dy) < margin) {
                return false;
            }
        }
    }
    return true; // Position sûre
}

// --- FONCTIONS DE SPAWN (SERVEUR) ---
function spawnTriangle() {
    if (triangles.length >= MAX_TRIANGLES) return;
    let x, y;
    do {
        x = Math.random() * mapWidth;
        y = Math.random() * mapHeight;
    } while (!isPositionSafe(x, y, 50));

    triangles.push({ 
        id: Date.now() + Math.random(),
        x, y, baseX: x, baseY: y,
        rotation: (Math.random() * 0.8) - 0.4, baseRotation: (Math.random() * 0.8) - 0.4, 
        scale: 1, 
        animTime: Math.random() * Math.PI * 2, 
        animSpeed: 0.01 + Math.random() * 0.005, 
        moveRadius: 5 + Math.random() * 5
    });
}
// (Répétez pour spawnSquare et spawnHexagon)
function spawnSquare() {
    if (squares.length >= MAX_SQUARES) return;
    let x, y;
    do {
        x = Math.random() * mapWidth;
        y = Math.random() * mapHeight;
    } while (!isPositionSafe(x, y, 50));
    
    squares.push({ 
        id: Date.now() + Math.random(),
        x, y, baseX: x, baseY: y,
        rotation: (Math.random() * 0.8) - 0.4, baseRotation: (Math.random() * 0.8) - 0.4,
        scale: 1, 
        animTime: Math.random() * Math.PI * 2, 
        animSpeed: 0.01 + Math.random() * 0.005, 
        moveRadius: 5 + Math.random() * 5 
    });
}
function spawnHexagon() {
    if (hexagons.length >= MAX_HEXAGONS) return;
    let x, y;
    do {
        x = Math.random() * mapWidth;
        y = Math.random() * mapHeight;
    } while (!isPositionSafe(x, y, 50));

    hexagons.push({ 
        id: Date.now() + Math.random(),
        x, y, baseX: x, baseY: y,
        rotation: (Math.random() * 0.8) - 0.4, baseRotation: (Math.random() * 0.8) - 0.4,
        scale: 1, 
        animTime: Math.random() * Math.PI * 2, 
        animSpeed: 0.01 + Math.random() * 0.005, 
        moveRadius: 5 + Math.random() * 5 
    });
}

// --- FONCTIONS DE MISE À JOUR (SERVEUR) ---
function updateItems() {
    const rotationAmount = (10 * Math.PI / 180); 
    const scaleAmount = 0.1; 
    const allItems = [...triangles, ...squares, ...hexagons];

    for (const item of allItems) {
        item.animTime += item.animSpeed;
        item.rotation = item.baseRotation + (Math.sin(item.animTime) * rotationAmount);
        item.scale = 1 + (Math.sin(item.animTime * 1.3) * scaleAmount);
        item.x = item.baseX + (Math.cos(item.animTime * 0.7) * item.moveRadius);
        item.y = item.baseY + (Math.sin(item.animTime * 0.7) * item.moveRadius);
    }
}

function updateProjectiles() {
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        
        switch (p.direction) {
            case 'up': p.y -= p.speed; break;
            case 'down': p.y += p.speed; break;
            case 'left': p.x -= p.speed; break;
            case 'right': p.x += p.speed; break;
        }

        // Collision avec les bords
        if (p.x < 0 || p.x > mapWidth || p.y < 0 || p.y > mapHeight) {
            io.emit('effect', { type: 'disintegration', x: p.x, y: p.y });
            projectiles.splice(i, 1);
            continue;
        }

        // Collision avec les traces de TOUS les joueurs
        for (const id in players) {
            const player = players[id];
            if (player.isDead) continue; // Ne pas toucher les morts
            if (player.trailHitData) continue; // Déjà en train d'être coupé

            const collisionDistance = p.size + (trailWidth / 2);
            const safeZone = Math.floor(150 / player.speed) + 10; 
            if (player.trail.length < safeZone) continue;
            
            for (let j = 0; j < player.trail.length - safeZone; j++) {
                const segment = player.trail[j];
                const dx = p.x - segment.x;
                const dy = p.y - segment.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < collisionDistance) {
                    player.trailHitData = { index: j, flash: 1.0 }; 
                    projectiles.splice(i, 1); 
                    break; 
                }
            }
        }
    }
}

function updatePlayers() {
    for (const id in players) {
        const player = players[id];
        
        // Ne pas mettre à jour les joueurs morts
        if (player.isDead) continue;

        // Gérer le flash de coupure
        if (player.trailHitData) {
            player.trailHitData.flash -= 0.05; 
            if (player.trailHitData.flash <= 0) {
                player.trail.splice(0, player.trailHitData.index + 1);
                player.trailHitData = null; 
            }
        }

        // Logique de vitesse (effets)
        player.speed += (player.currentTargetSpeed - player.speed) * player.speedLerpFactor;
        if (Math.abs(player.currentTargetSpeed - player.speed) < 0.01) {
            player.speed = player.currentTargetSpeed;
        }

        // Logique de direction
        if (player.requestedDirection === 'up' && player.currentDirection !== 'down') player.currentDirection = 'up';
        if (player.requestedDirection === 'down' && player.currentDirection !== 'up') player.currentDirection = 'down';
        if (player.requestedDirection === 'left' && player.currentDirection !== 'right') player.currentDirection = 'left';
        if (player.requestedDirection === 'right' && player.currentDirection !== 'left') player.currentDirection = 'right';
        
        // Mouvement
        switch (player.currentDirection) {
            case 'up': player.y -= player.speed; break;
            case 'down': player.y += player.speed; break;
            case 'left': player.x -= player.speed; break;
            case 'right': player.x += player.speed; break;
        }

        // Ajout à la trace
        player.trail.push({ x: player.x, y: player.y });
        const currentMaxSegments = Math.floor(maxTrailPixels / player.speed);
        while (player.trail.length > currentMaxSegments) player.trail.shift();

        // --- Vérification des Collisions ---
        
        // 1. Collisions Bords
        if (player.x - playerRadius <= 0 || player.x + playerRadius >= mapWidth ||
            player.y - playerRadius <= 0 || player.y + playerRadius >= mapHeight) {
            playerDeath(id);
            continue;
        }

        // 2. Collision sa propre trace
        const collisionDistance = (trailWidth / 2); 
        const safeZone = Math.floor(150 / player.speed) + 10; 
        if (player.trail.length >= safeZone) {
            for (let i = 0; i < player.trail.length - safeZone; i++) {
                const segment = player.trail[i];
                const dx = player.x - segment.x; 
                const dy = player.y - segment.y; 
                if (Math.sqrt(dx * dx + dy * dy) < collisionDistance) {
                    playerDeath(id);
                    continue; 
                }
            }
        }
        
        // 3. Collision Items (Triangles)
        for (let i = triangles.length - 1; i >= 0; i--) {
            const tri = triangles[i];
            const dx = player.x - tri.x;
            const dy = player.y - tri.y;
            if (Math.sqrt(dx*dx + dy*dy) < playerRadius + (24 / 1.5) * tri.scale) {
                triangles.splice(i, 1);
                // (Logique d'effet à ajouter)
            }
        }
        // (Répétez pour squares et hexagons)
        
        // 4. Collision Hexagons (Munitions)
        if (!player.isInfiniteAmmo) {
            for (let i = hexagons.length - 1; i >= 0; i--) {
                const hex = hexagons[i];
                const dx = player.x - hex.x;
                const dy = player.y - hex.y;
                if (Math.sqrt(dx*dx + dy*dy) < playerRadius + (14 * 1.2) * hex.scale) {
                    hexagons.splice(i, 1); 
                    player.ammo++;
                }
            }
        }
    }
}

// --- GESTION DE LA MORT (SERVEUR) ---
function playerDeath(id) {
    if (players[id]) {
        players[id].isDead = true;
        
        // Prévenir tout le monde que ce joueur est mort
        io.emit('playerDied', { 
            id: id, 
            x: players[id].x, 
            y: players[id].y,
            color: players[id].color // Pour les particules
        });
    }
}

// --- FONCTIONS D'EFFETS (SERVEUR) ---
function activateSlowdown(player) {
    if (player.isSpedUp) {
        player.isSpedUp = false;
        if (player.speedUpTimeoutId) clearTimeout(player.speedUpTimeoutId);
        player.speedUpTimeoutId = null;
        player.currentTargetSpeed = basePlayerSpeed;
        return;
    }
    if (player.slowDownTimeoutId) clearTimeout(player.slowDownTimeoutId);
    player.isSlowed = true;
    player.currentTargetSpeed = basePlayerSpeed * 0.7;
    player.slowDownTimeoutId = setTimeout(() => {
        player.currentTargetSpeed = basePlayerSpeed;
        player.isSlowed = false;
        player.slowDownTimeoutId = null;
    }, 10000); // 10 secondes
}

function activateSpeedup(player) {
    if (player.isSlowed) {
        player.isSlowed = false;
        if (player.slowDownTimeoutId) clearTimeout(player.slowDownTimeoutId);
        player.slowDownTimeoutId = null;
        player.currentTargetSpeed = basePlayerSpeed;
        return;
    }
    if (player.speedUpTimeoutId) clearTimeout(player.speedUpTimeoutId);
    player.isSpedUp = true;
    player.currentTargetSpeed = basePlayerSpeed * 1.3;
    player.speedUpTimeoutId = setTimeout(() => {
        player.currentTargetSpeed = basePlayerSpeed;
        player.isSpedUp = false;
        player.speedUpTimeoutId = null;
    }, 10000); // 10 secondes
}

// --- GESTION DE LA CONNEXION ---
io.on('connection', (socket) => {
    console.log(`Un joueur s'est connecté: ${socket.id}`);

    // Étape 1: Le joueur rejoint
    socket.on('joinGame', (data) => {
        console.log(`Le joueur ${socket.id} rejoint avec le nom: ${data.name}`);
        
        // Crée le joueur
        players[socket.id] = {
            id: socket.id,
            name: data.name,
            x: Math.random() * (mapWidth - 200) + 100,
            y: Math.random() * (mapHeight - 200) + 100,
            color: `hsl(${Math.random() * 360}, 100%, 50%)`, // Couleur aléatoire
            
            trail: [],
            ammo: 0,
            isInfiniteAmmo: false,
            
            speed: basePlayerSpeed,
            currentTargetSpeed: basePlayerSpeed,
            speedLerpFactor: 0.1,
            
            currentDirection: 'up',
            requestedDirection: 'up',
            
            isDead: false,
            trailHitData: null,
			isSlowed: false,
            isSpedUp: false,
            slowDownTimeoutId: null,
            speedUpTimeoutId: null
        };

        // Ajoute un segment de trace initial pour éviter les auto-collisions
        players[socket.id].trail.push({ x: players[socket.id].x, y: players[socket.id].y });

        // VÉRIFIEZ CETTE PARTIE :
        // On dit au joueur qui il est et que le jeu démarre
        socket.emit('gameStarted', { 
            id: socket.id,
            allPlayers: players, // <--- Assurez-vous d'envoyer 'allPlayers'
        });
        
        // On prévient tous les AUTRES joueurs
        socket.broadcast.emit('newPlayer', players[socket.id]);
    });

    // Étape 2: Gérer les inputs
    socket.on('input', (data) => {
        const player = players[socket.id];
        if (!player || player.isDead) return; // Ignore les inputs des morts

        if (data.direction) {
            player.requestedDirection = data.direction;
        }
        if (data.action === 'shoot') {
            shootProjectile(player);
        }
        if (data.action === 'toggleCheat') {
            player.isInfiniteAmmo = !player.isInfiniteAmmo;
            player.ammo = player.isInfiniteAmmo ? 1 : 0;
        }
    });

    // Étape 3: Gérer la déconnexion
    socket.on('disconnect', () => {
        console.log(`Le joueur s'est déconnecté: ${socket.id}`);
        delete players[socket.id];
        // Prévenir tout le monde
        io.emit('playerLeft', socket.id);
    });
});

function shootProjectile(player) {
    if (player.ammo === 0 || player.trailHitData) return;
    
    if (!player.isInfiniteAmmo) {
        player.ammo--;
    }
    
    projectiles.push({
        id: Date.now() + Math.random(),
        ownerId: player.id,
        x: player.x,
        y: player.y,
        direction: player.currentDirection,
        speed: projectileSpeed,
        size: 5 // ammoHexagonSize
    });
}

// --- BOUCLE DE JEU PRINCIPALE (SERVEUR) ---
setInterval(() => {
    updatePlayers();
    updateProjectiles();
    updateItems();
    
    // Envoyer l'état complet du jeu à tout le monde
    io.emit('gameState', {
        players: players,
        triangles: triangles,
        squares: squares,
        hexagons: hexagons,
        projectiles: projectiles
    });
}, 1000 / 60); // 60 fois par seconde

// Spawners d'items
setInterval(spawnTriangle, 10000);
setInterval(spawnSquare, 10000);
setInterval(spawnHexagon, 15000);

// 5. Démarrer le serveur
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Serveur démarré sur le port ${PORT}`);
    // Pré-remplir le jeu
    for (let i = 0; i < MAX_TRIANGLES; i++) spawnTriangle();
    for (let i = 0; i < MAX_SQUARES; i++) spawnSquare();
    for (let i = 0; i < MAX_HEXAGONS; i++) spawnHexagon();
});