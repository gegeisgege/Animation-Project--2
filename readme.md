================================================================================
3D TRAIN VISUALIZATION - MIDTERM PROJECT
Advanced Computer Graphics - NTUST 2025 Fall
================================================================================

PROJECT OVERVIEW
--------------------------------------------------------------------------------
This project implements a realistic 3D train animation system that reads 
multiple file formats (OBJ, GLB, TXT) and animates two connected train models 
along a racing track path with smooth, snake-like movement.

SYSTEM REQUIREMENTS
--------------------------------------------------------------------------------
- Modern web browser (Chrome, Firefox, Edge, or Safari)
- Internet connection (for loading Three.js libraries from CDN)
- Local web server (required for loading local files)

FILES INCLUDED
--------------------------------------------------------------------------------
index.html          - Main HTML file with UI controls
main.js             - JavaScript code for train animation and 3D rendering
Train1.obj          - First train model (engine)
Train1.mtl          - Material file for Train1
Train2.obj          - Second train model (cart)
Train2.mtl          - Material file for Train2
Wood1.jpg           - Wood texture for trains
MarioKart8.glb      - Racing track 3D model
Track.txt           - Path data (XYZ coordinates with normals)
README.txt          - This file
Documentation.pdf   - Technical documentation (2 pages)

HOW TO RUN
--------------------------------------------------------------------------------

METHOD 1: Using npx http-server (Recommended - No Installation Required)
1. Open terminal/command prompt in the project folder
2. Run: npx http-server
3. Open browser and go to: http://localhost:8080
4. The application will load automatically

METHOD 2: Using VS Code
1. Install "Live Server" extension in VS Code
2. Right-click on index.html
3. Select "Open with Live Server"

IMPORTANT: Do NOT open index.html directly by double-clicking!
This will cause CORS errors and prevent file loading.

CONTROLS
--------------------------------------------------------------------------------
Mouse Controls:
- Left Click + Drag     : Rotate camera view
- Right Click + Drag    : Pan camera position
- Scroll Wheel          : Zoom in/out

UI Controls:
- "Enable Camera Follow" : Toggle cinematic camera that follows Train1
- When active, camera smoothly tracks behind the leading train

FEATURES
--------------------------------------------------------------------------------
✓ Loads multiple 3D file formats (OBJ, GLB, TXT)
✓ Realistic snake-like train movement along curved path
✓ Two trains connected with joint (Train1 leads, Train2 follows)
✓ Proper coordinate system transformation (X=forward, Y=right, Z=up)
✓ Smooth interpolation for position and rotation
✓ Camera follow mode for cinematic viewing
✓ Modern, minimalistic UI with glassmorphism design
✓ Responsive controls with visual feedback

TECHNICAL HIGHLIGHTS
--------------------------------------------------------------------------------
- Path interpolation using Catmull-Rom spline curves
- Normal vector interpolation for smooth track following
- Quaternion-based rotation for stable orientation
- Real-time transformation matrix calculations
- Physics-based joint connection between trains
- Optimized rendering with Three.js (r128)

TROUBLESHOOTING
--------------------------------------------------------------------------------
Problem: Black screen or nothing loads
Solution: Make sure you're using a local web server (see "How to Run")

Problem: Trains not visible
Solution: Check browser console (F12) for error messages
         Ensure all files are in the same directory

Problem: Textures missing
Solution: Verify Wood1.jpg is in the project folder
         Check file permissions

Problem: Camera controls not working
Solution: Click on the 3D viewport to focus
         Try refreshing the page (F5)

BROWSER COMPATIBILITY
--------------------------------------------------------------------------------
Tested and working on:
✓ Google Chrome (v90+)
✓ Mozilla Firefox (v88+)
✓ Microsoft Edge (v90+)
✓ Safari (v14+)

DEPENDENCIES (Loaded from CDN)
--------------------------------------------------------------------------------
- Three.js r128 (Core 3D library)
- OrbitControls (Camera control)
- OBJLoader (OBJ file loading)
- MTLLoader (Material file loading)
- GLTFLoader (GLB file loading)

AI DISCLOSURE
--------------------------------------------------------------------------------
This project was developed with assistance from Claude AI (Anthropic) for:
- Code structure and optimization
- Three.js implementation
- Animation algorithms
- UI design and styling
- Documentation

All core concepts, algorithms, and creative decisions were understood
and implemented with full comprehension.

CREDITS
--------------------------------------------------------------------------------
Course: Advanced Computer Graphics - NTUST 2025 Fall
Track Model: Modified from Sketchfab (Mario Kart 8 - DS Shroom Ridge)
Original: https://sketchfab.com/3d-models/mario-kart-8-deluxe-ds-shroom-ridge-d938daba84ab40e6afea30156725a192

CONTACT
--------------------------------------------------------------------------------
For questions or issues, please contact through the course Moodle page.

================================================================================
Last Updated: November 2025
================================================================================