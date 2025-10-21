// Attend que la page soit chargée
window.addEventListener('load', () => {
    
    // NOUVEAU : Initialise la connexion au serveur
    const socket = io();

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');

    // --- Éléments du Lobby ---
    const lobby = document.getElementById('lobby');
    const pseudoInput = document.getElementById('pseudoInput');
    const startButton = document.getElementById('startButton');

    // --- Variables d'état (Client) ---
    let isGameStarted = false; 
    let isGameOver = false; // L'état de NOTRE joueur
    let myId = null; // Notre ID socket

    // --- Variables de stockage (Client) ---
    // Celles-ci contiendront ce que le serveur nous envoie
    let allPlayers = {};
    let allTriangles = [];
    let allSquares = [];
    let allHexagons = [];
    let allProjectiles = [];

    // --- Constantes du jeu (Juste pour le dessin) ---
    const gridSize = 40; 
    const mapWidth = 5000;
    const mapHeight = 5000;
    const playerRadius = 6;
    const trailWidth = 4;
    const ammoHexagonSize = 5;
    const triangleSize = 24;
    const squareSize = 24;
    const hexagonSize = 14;
    const triangleColor = '#00FFFF';
    const squareColor = '#FF5A20';
    const hexagonColor = '#FFFFFF';
    const minimapSize = 250;
    const minimapMargin = 20;
    const minimapBorderColor = '#444444';
    const minimapBorderWidth = 6;
    const borderGlowColor = '#25B2DD'; 
    const borderThickness = 5; 
    const borderProximityThreshold = 300; 
    
    // --- Variables de la caméra (Client) ---
    let offsetX = 0;
    let offsetY = 0;

    // --- Effets visuels (Client) ---
    let particleEffects = [];
    let glowPulse = 0;
    let glowPulseDirection = 1;
    const glowPulseSpeed = 0.3;
    const glowPulseMax = 10;
    
    let gameOverTimer = 0; 
    const DEATH_ANIM_FRAMES = 30; 
    const FADE_IN_FRAMES = 120; 


    // --- FONCTIONS COOKIES (Inchangé) ---
    function setCookie(name, value, days) {
        let expires = "";
        if (days) {
            let date = new Date();
            date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
            expires = "; expires=" + date.toUTCString();
        }
        document.cookie = name + "=" + (value || "") + expires + "; path=/; SameSite=Strict";
    }
    function getCookie(name) {
        let nameEQ = name + "=";
        let ca = document.cookie.split(';');
        for(let i=0; i < ca.length; i++) {
            let c = ca[i];
            while (c.charAt(0) == ' ') c = c.substring(1,c.length);
            if (c.indexOf(nameEQ) == 0) return c.substring(nameEQ.length,c.length);
        }
        return null;
    }

    // --- HELPERS DE DESSIN (Inchangé) ---
    function drawHexagonShape(centerX, centerY, size) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const x = centerX + size * Math.cos(angle);
            const y = centerY + size * Math.sin(angle);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
    }
    
    // --- FONCTIONS DE DESSIN (MODIFIÉES) ---
    // Elles dessinent maintenant depuis les variables "all..."
    
    function drawTriangles() {
        const height = triangleSize * (Math.sqrt(3) / 2);
        ctx.fillStyle = triangleColor;
        ctx.shadowColor = triangleColor;
        ctx.shadowBlur = 15 + glowPulse; 

        for (const tri of allTriangles) {
            const screenX = tri.x - offsetX;
            const screenY = tri.y - offsetY;
            const scaledSize = triangleSize * tri.scale;
            if (screenX < -scaledSize || screenX > canvas.width + scaledSize || 
                screenY < -scaledSize || screenY > canvas.height + scaledSize) continue;
            
            ctx.save();
            ctx.translate(screenX, screenY);
            ctx.rotate(tri.rotation);
            ctx.scale(tri.scale, tri.scale); 
            ctx.beginPath();
            ctx.moveTo(0, -height * (2/3)); 
            ctx.lineTo(-triangleSize / 2, height * (1/3)); 
            ctx.lineTo(triangleSize / 2, height * (1/3)); 
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    function drawSquares() {
        ctx.fillStyle = squareColor;
        ctx.shadowColor = squareColor;
        ctx.shadowBlur = 15 + glowPulse;
        for (const sq of allSquares) {
            const screenX = sq.x - offsetX;
            const screenY = sq.y - offsetY;
            const scaledSize = squareSize * sq.scale;
            if (screenX < -scaledSize || screenX > canvas.width + scaledSize || 
                screenY < -scaledSize || screenY > canvas.height + scaledSize) continue;
            
            ctx.save();
            ctx.translate(screenX, screenY);
            ctx.rotate(sq.rotation);
            ctx.scale(sq.scale, sq.scale); 
            ctx.fillRect(-squareSize / 2, -squareSize / 2, squareSize, squareSize);
            ctx.restore();
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    function drawHexagons() {
        ctx.fillStyle = hexagonColor;
        ctx.shadowColor = hexagonColor;
        ctx.shadowBlur = 15 + glowPulse;
        for (const hex of allHexagons) {
            const screenX = hex.x - offsetX;
            const screenY = hex.y - offsetY;
            const scaledSize = hexagonSize * hex.scale;
            if (screenX < -scaledSize*2 || screenX > canvas.width + scaledSize*2 || 
                screenY < -scaledSize*2 || screenY > canvas.height + scaledSize*2) continue;
            
            ctx.save();
            ctx.translate(screenX, screenY);
            ctx.rotate(hex.rotation);
            ctx.scale(hex.scale, hex.scale); 
            drawHexagonShape(0, 0, hexagonSize);
            ctx.fill();
            ctx.restore();
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }
    
function drawTerrain() {
        ctx.fillStyle = '#111111';
        ctx.fillRect(0, 0, canvas.width, canvas.height); 
        ctx.strokeStyle = '#4A4A4A'; 
        ctx.lineWidth = 1; 
        ctx.setLineDash([1, 5]); 
        ctx.lineCap = 'round';
        const worldLeft = offsetX;
        const worldTop = offsetY;
        const worldRight = offsetX + canvas.width;
        const worldBottom = offsetY + canvas.height;
        const startX = Math.floor(worldLeft / gridSize) * gridSize;
        const startY = Math.floor(worldTop / gridSize) * gridSize;
        for (let x = startX; x <= worldRight; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x - offsetX, 0); 
            ctx.lineTo(x - offsetX, canvas.height); 
            ctx.stroke(); 
        }
        for (let y = startY; y <= worldBottom; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y - offsetY); 
            ctx.lineTo(canvas.width, y - offsetY); 
            ctx.stroke(); 
        }
        ctx.setLineDash([]);
        ctx.lineCap = 'butt';

        // --- AJOUTEZ TOUT LE BLOC CI-DESSOUS ---
        ctx.fillStyle = `rgba(37, 178, 221, 0.5)`; // La couleur avec opacité
        const mapScreenX_start = 0 - offsetX;
        const mapScreenY_start = 0 - offsetY;
        const mapScreenX_end = mapWidth - offsetX;
        const mapScreenY_end = mapHeight - offsetY;
        
        // Dessine les rectangles "hors-limites"
        if (mapScreenY_start > 0) ctx.fillRect(0, 0, canvas.width, mapScreenY_start);
        if (mapScreenY_end < canvas.height) ctx.fillRect(0, mapScreenY_end, canvas.width, canvas.height - mapScreenY_end);
        let y = Math.max(0, mapScreenY_start);
        let h = Math.min(canvas.height, mapScreenY_end) - y;
        if (mapScreenX_start > 0) ctx.fillRect(0, y, mapScreenX_start, h);
        if (mapScreenX_end < canvas.width) ctx.fillRect(mapScreenX_end, y, canvas.width - mapScreenX_end, h);
        // --- FIN DU BLOC À AJOUTER ---
    }

    // NOUVEAU : Fonctions de dessin pour TOUS les joueurs
    function drawPlayerName(player, playerScreenX, playerScreenY) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const textY = playerScreenY - playerRadius - 15; 
        ctx.fillText(player.name, playerScreenX, textY);
    }

    function drawTrail(player) {
        if (player.trail.length === 0) return; 
        
        ctx.lineCap = 'round'; 
        ctx.lineJoin = 'round'; 
        let trailStart = 0;
        
        if (player.trailHitData) {
            trailStart = player.trailHitData.index + 1; 
            ctx.strokeStyle = `rgba(255, 255, 255, ${player.trailHitData.flash})`;
            ctx.lineWidth = trailWidth + 2;
            ctx.shadowColor = 'white';
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.moveTo(player.trail[0].x - offsetX, player.trail[0].y - offsetY);
            for (let i = 1; i <= player.trailHitData.index; i++) {
                ctx.lineTo(player.trail[i].x - offsetX, player.trail[i].y - offsetY);
            }
            ctx.stroke();
        }
        
        if (trailStart >= player.trail.length) {
             ctx.shadowColor = 'transparent';
             ctx.shadowBlur = 0;
             return; 
        }
        
        ctx.strokeStyle = player.color; 
        ctx.lineWidth = trailWidth;
        ctx.shadowColor = player.color; 
        ctx.shadowBlur = 20;
        
        ctx.beginPath();
        ctx.moveTo(player.trail[trailStart].x - offsetX, player.trail[trailStart].y - offsetY);
        for (let i = trailStart + 1; i < player.trail.length; i++) {
            ctx.lineTo(player.trail[i].x - offsetX, player.trail[i].y - offsetY);
        }
        ctx.stroke();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    function drawPlayer(player, playerScreenX, playerScreenY) {
        ctx.shadowColor = player.color;
        ctx.shadowBlur = 25;
        ctx.fillStyle = player.color; 
        ctx.beginPath();
        ctx.arc(playerScreenX, playerScreenY, playerRadius + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(playerScreenX, playerScreenY, playerRadius, 0, Math.PI * 2);
        ctx.fillStyle = player.color;
        ctx.fill();
    }

    function drawPlayerAmmo(player, playerScreenX, playerScreenY) {
        if (player.ammo === 0) return;
        ctx.fillStyle = hexagonColor;
        ctx.shadowColor = hexagonColor;
        ctx.shadowBlur = 10;
        ctx.save();
        ctx.translate(playerScreenX, playerScreenY);
        ctx.rotate(Date.now() / 1000); 
        drawHexagonShape(0, 0, ammoHexagonSize);
        ctx.fill();
        ctx.fillStyle = "black";
        ctx.font = "bold 8px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const ammoText = player.isInfiniteAmmo ? "∞" : player.ammo;
        ctx.fillText(ammoText, 0, 1);
        ctx.restore();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    // --- SYSTÈME DE PARTICULES (Client) ---
    function spawnDisintegrationEffect(x, y) {
        for (let i = 0; i < 15; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 2 + 1;
            particleEffects.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 30, 
                color: hexagonColor
            });
        }
    }

    function spawnPlayerDeathEffect(x, y, color) {
        for (let i = 0; i < 40; i++) { 
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 3 + 1.5; 
            particleEffects.push({
                x, y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 40, 
                color: color 
            });
        }
    }

    function updateParticles() {
        for (let i = particleEffects.length - 1; i >= 0; i--) {
            const p = particleEffects[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life--;
            if (p.life <= 0) {
                particleEffects.splice(i, 1);
            }
        }
    }

    function drawParticles() {
        if (particleEffects.length > 0) {
            ctx.save();
            for (const p of particleEffects) {
                const opacity = p.life / 40.0; 
                ctx.fillStyle = p.color;
                ctx.globalAlpha = opacity; 
                ctx.fillRect(p.x - offsetX - 1, p.y - offsetY - 1, 2, 2);
            }
            ctx.globalAlpha = 1.0;
            ctx.restore();
        }
    }

    function drawProjectiles() {
        if (allProjectiles.length === 0) return;
        ctx.fillStyle = hexagonColor;
        ctx.shadowColor = hexagonColor;
        ctx.shadowBlur = 15;
        for (const p of allProjectiles) {
            const screenX = p.x - offsetX;
            const screenY = p.y - offsetY;
            ctx.save();
            ctx.translate(screenX, screenY);
            drawHexagonShape(0, 0, p.size);
            ctx.fill();
            ctx.restore();
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    function drawBorders() {
        // (Cette fonction dépend de la position de NOTRE joueur)
        const myPlayer = allPlayers[myId];
        if (!myPlayer) return;
        
        ctx.strokeStyle = borderGlowColor;
        ctx.lineWidth = borderThickness;
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter'; 
        const distLeft = myPlayer.x;
        const distRight = mapWidth - myPlayer.x;
        const distTop = myPlayer.y;
        const distBottom = mapHeight - myPlayer.y;
        let glowFactor = 0;
        if (distLeft < borderProximityThreshold) glowFactor = Math.max(glowFactor, 1 - (distLeft / borderProximityThreshold));
        if (distRight < borderProximityThreshold) glowFactor = Math.max(glowFactor, 1 - (distRight / borderProximityThreshold));
        if (distTop < borderProximityThreshold) glowFactor = Math.max(glowFactor, 1 - (distTop / borderProximityThreshold));
        if (distBottom < borderProximityThreshold) glowFactor = Math.max(glowFactor, 1 - (distBottom / borderProximityThreshold));
        ctx.shadowColor = borderGlowColor;
        ctx.shadowBlur = glowFactor * 30; 
        ctx.beginPath();
        ctx.moveTo(0 - offsetX, 0 - offsetY);
        ctx.lineTo(0 - offsetX, mapHeight - offsetY);
        ctx.moveTo(mapWidth - offsetX, 0 - offsetY);
        ctx.lineTo(mapWidth - offsetX, mapHeight - offsetY);
        ctx.moveTo(0 - offsetX, 0 - offsetY);
        ctx.lineTo(mapWidth - offsetX, 0 - offsetY);
        ctx.moveTo(0 - offsetX, mapHeight - offsetY);
        ctx.lineTo(mapWidth - offsetX, mapHeight - offsetY);
        ctx.stroke();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    // --- DESSIN UI (Client) ---
    function drawMinimap() {
        const mapX = canvas.width - minimapSize - minimapMargin;
        const mapY = canvas.height - minimapSize - minimapMargin;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.strokeStyle = minimapBorderColor;
        ctx.lineWidth = minimapBorderWidth;
        ctx.fillRect(mapX, mapY, minimapSize, minimapSize);
        ctx.strokeRect(mapX, mapY, minimapSize, minimapSize);
        
        // Dessine tous les joueurs sur la minimap
        for (const id in allPlayers) {
            const player = allPlayers[id];
            if (player.isDead) continue;
            const playerMapX = mapX + (player.x / mapWidth) * minimapSize;
            const playerMapY = mapY + (player.y / mapHeight) * minimapSize;
            ctx.fillStyle = player.color;
            ctx.beginPath();
            ctx.arc(playerMapX, playerMapY, (id === myId) ? 5 : 3, 0, Math.PI * 2); 
            ctx.fill();
        }
    }

    function drawLength() {
        const myPlayer = allPlayers[myId];
        if (!myPlayer) return;
        const currentLength = (myPlayer.trail.length - 1) * myPlayer.speed;
        const margin = 20;
        const text = `Length : ${Math.floor(currentLength)}`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '10px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(text, margin, canvas.height - margin);
    }

    function drawShootMessage() {
        const myPlayer = allPlayers[myId];
        if (!myPlayer || myPlayer.ammo === 0) return;
        
        const ammoText = myPlayer.isInfiniteAmmo ? "(∞)" : `(x${myPlayer.ammo})`;
        const text = `PRESS SPACEBAR TO SHOOT ${ammoText}`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'black';
        ctx.shadowBlur = 5;
        ctx.fillText(text, canvas.width / 2, canvas.height - 30);
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    }

    function drawGameOverScreen() {
        // Cette fonction n'est appelée que si NOTRE joueur est mort
        gameOverTimer++;
        
        let fadePercent = Math.min(1.0, Math.max(0, (gameOverTimer - DEATH_ANIM_FRAMES)) / FADE_IN_FRAMES);

        ctx.fillStyle = `rgba(0, 0, 0, ${0.75 * fadePercent})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.fillStyle = `rgba(255, 255, 255, ${fadePercent})`;
        ctx.font = '50px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2);
        ctx.font = '20px Arial';
        ctx.fillText('Appuyez sur [Entrée] pour recommencer', canvas.width / 2, canvas.height / 2 + 50);
    }

    // --- GESTION DES ENTRÉES (MODIFIÉ) ---
    // On ne fait qu'ENVOYER les inputs au serveur
    function setupInput() {
        window.addEventListener('keydown', (e) => {
            if (isGameOver) {
                if (e.key === 'Enter') {
                    returnToLobby(); 
                }
                return;
            }
            
            // Le cheat est local ET serveur
            if (e.key === 'Control') {
                e.preventDefault(); 
                socket.emit('input', { action: 'toggleCheat' });
            }

            if (!isGameStarted) return; 

            // Envoi des inputs au serveur
            switch (e.key) {
                case 'ArrowUp': e.preventDefault(); socket.emit('input', { direction: 'up' }); break;
                case 'ArrowDown': e.preventDefault(); socket.emit('input', { direction: 'down' }); break;
                case 'ArrowLeft': e.preventDefault(); socket.emit('input', { direction: 'left' }); break;
                case 'ArrowRight': e.preventDefault(); socket.emit('input', { direction: 'right' }); break;
                case ' ': e.preventDefault(); socket.emit('input', { action: 'shoot' }); break;
            }
        });
    }

    // --- GESTION DU SOCKET.IO (NOUVEAU) ---
    
    // Le serveur nous dit que nous avons rejoint le jeu
   // Le serveur nous dit que nous avons rejoint le jeu
    socket.on('gameStarted', (data) => {
        
        // NOUVEAU : On "espionne" ce que le serveur envoie
        console.log("Données reçues de 'gameStarted':", data); 
            
        // La garde vérifie les données
        if (!data || !data.allPlayers || !data.id) {
            console.error("Les données sont invalides. Arrêt."); // Message plus simple
            return; 
        }
        
        myId = data.id;
        allPlayers = data.allPlayers;
        isGameStarted = true;
        isGameOver = false;
        gameOverTimer = 0;
        
        // On lance la boucle de DESSIN
        gameLoop();
    });

    // Le serveur envoie l'état complet du jeu
   // Le serveur envoie l'état complet du jeu
    socket.on('gameState', (state) => {
        // MODIFIÉ : Ajout de vérifications
        if (!isGameStarted || !state || !state.players) {
            return;
        }
        allPlayers = state.players;
        allTriangles = state.triangles;
        allSquares = state.squares;
        allHexagons = state.hexagons;
        allProjectiles = state.projectiles;
    });

    // Un autre joueur nous a rejoint
    socket.on('newPlayer', (player) => {
        allPlayers[player.id] = player;
    });

    // Un joueur est parti
    socket.on('playerLeft', (id) => {
        delete allPlayers[id];
    });

    // Un joueur (peut-être nous) est mort
    socket.on('playerDied', (data) => {
        // Spawne les particules de mort
        spawnPlayerDeathEffect(data.x, data.y, data.color);
        
        // Si c'est NOUS qui sommes morts
        if (data.id === myId) {
            isGameOver = true;
            gameOverTimer = 0;
        } else {
            // Si c'est un autre joueur, on le marque comme mort pour ne plus le dessiner
            if (allPlayers[data.id]) {
                allPlayers[data.id].isDead = true; 
            }
        }
    });

    // Le serveur nous dit de créer un effet visuel
    socket.on('effect', (data) => {
        if (data.type === 'disintegration') {
            spawnDisintegrationEffect(data.x, data.y);
        }
    });


   // --- BOUCLE DE JEU (MODIFIÉE ET CORRIGÉE) ---
    // C'est maintenant une boucle de DESSIN
    function gameLoop() {
       if (!isGameStarted) return;
        
        // GARDE PRINCIPALE :
        // Vérifie si allPlayers existe ET si notre joueur est dedans
        const myPlayer = allPlayers ? allPlayers[myId] : null;

        // --- 1. Mettre à jour les effets visuels locaux ---
        // (On fait ça même si le joueur est mort, pour les particules)
        updateParticles();
        glowPulse += glowPulseSpeed * glowPulseDirection;
        if (glowPulse > glowPulseMax || glowPulse < 0) {
            glowPulseDirection *= -1;
            glowPulse = Math.max(0, Math.min(glowPulse, glowPulseMax));
        }
        
        // --- 2. Si on est mort (Game Over) ---
        if (isGameOver || !myPlayer) {
            // On ne centre plus la caméra, on dessine juste le fond
            // et l'écran de Game Over
            drawTerrain();
            drawBorders(); // Dessine les bordures (sans glow)
            drawParticles(); // Dessine les particules de mort
            if(isGameOver) {
                drawGameOverScreen();
            }
            
            // On continue la boucle d'animation
            requestAnimationFrame(gameLoop);
            return; // On arrête ici
        }

        // --- 3. Mettre à jour la caméra (on est vivant) ---
        // On utilise le 'myPlayer' déclaré en haut
        if (myPlayer && !myPlayer.isDead) {
            // Centre la caméra sur notre joueur
            offsetX = myPlayer.x - (canvas.width / 2);
            offsetY = myPlayer.y - (canvas.height / 2);
        }
        
        // --- 4. Dessiner le monde (on est vivant) ---
        drawTerrain();
        drawTriangles(); 
        drawSquares(); 
        drawHexagons(); 
        drawBorders(); // Cette fonction a sa propre garde
        drawProjectiles();
        drawParticles();
        
        // --- 5. Dessiner tous les joueurs (on est vivant) ---
        for (const id in allPlayers) {
            const player = allPlayers[id];
            
            // Ne dessine pas les joueurs morts
            if (player.isDead) continue; 
            
            const playerScreenX = player.x - offsetX;
            const playerScreenY = player.y - offsetY;
            
            drawTrail(player);
            drawPlayer(player, playerScreenX, playerScreenY);
            drawPlayerName(player, playerScreenX, playerScreenY);
            drawPlayerAmmo(player, playerScreenX, playerScreenY);
        }
        
        // --- 6. Dessiner l'UI (on est vivant) ---
        drawMinimap(); 
        drawLength(); 
        drawShootMessage(); 
        
        // Continue la boucle
        requestAnimationFrame(gameLoop);
    }

    // Redimensionnement (Inchangé)
    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        
        if (!isGameStarted) {
            offsetX = (mapWidth / 2) - (canvas.width / 2);
            offsetY = (mapHeight / 2) - (canvas.height / 2);
            drawTerrain(); 
        }
    }
    
    // --- FONCTION POUR DÉMARRER LE JEU (MODIFIÉE) ---
    function startGame() {
        const playerName = pseudoInput.value.trim();
        if (playerName.length === 0) {
            pseudoInput.style.borderColor = "red";
            return;
        }
        pseudoInput.style.borderColor = "#666"; 
        setCookie('playerPseudo', playerName, 7); 
        lobby.classList.add('hidden'); 
        
        // On DIT au serveur qu'on veut rejoindre
        socket.emit('joinGame', { name: playerName });
    }

    // --- FONCTION RETOURNER AU LOBBY (MODIFIÉE) ---
    function returnToLobby() {
        isGameOver = false;
        isGameStarted = false; 
        myId = null;
        allPlayers = {};
        // (Le socket est toujours connecté)
        
        lobby.classList.remove('hidden'); 
        resizeCanvas(); 
    }

    // --- DÉMARRAGE ---
    setupInput();
    window.addEventListener('resize', resizeCanvas);
    startButton.addEventListener('click', startGame);
    
    pseudoInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !isGameStarted) { 
            startGame();
        } else {
            pseudoInput.style.borderColor = "#666"; 
        }
    });

    const savedPseudo = getCookie('playerPseudo');
    if (savedPseudo) {
        pseudoInput.value = savedPseudo;
    }
    
    resizeCanvas(); 
});