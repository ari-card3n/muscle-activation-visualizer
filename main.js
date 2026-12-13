
import * as THREE from 'three';
import { OrbitControls } from
  'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from
  'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

import { exercises } from './exercises.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x151515);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(3, 2, 5);

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 2)
);

renderer.outputColorSpace = THREE.SRGBColorSpace;

document.body.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(
  0xffffff,
  1.5
);

scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(
  0xffffff,
  3
);

directionalLight.position.set(5, 10, 7);
scene.add(directionalLight);

const controls = new OrbitControls(
  camera,
  renderer.domElement
);

controls.enableDamping = true;

// =====================================
// MODEL
// =====================================

let model = null;

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/');

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

loader.load(
  './myology-new.glb',

  (gltf) => {

    model = gltf.scene;
    scene.add(model);

    // Center the model
    const box = new THREE.Box3().setFromObject(model);

    const center = box.getCenter(
      new THREE.Vector3()
    );

    const size = box.getSize(
      new THREE.Vector3()
    );

    model.position.sub(center);

    // Adjust camera to model size
    const maxDimension = Math.max(
      size.x,
      size.y,
      size.z
    );

    const distance = maxDimension /
      (2 * Math.tan(
        THREE.MathUtils.degToRad(camera.fov / 2)
      ));

    camera.position.set(
      distance * 0.8,
      distance * 0.5,
      distance * 1.5
    );

    camera.near = Math.max(
      distance / 100,
      0.01
    );

    camera.far = Math.max(
      distance * 100,
      100
    );

    camera.updateProjectionMatrix();

    controls.target.set(0, 0, 0);
    controls.update();

  },

  undefined,

  (error) => {
    console.error("Error loading model:", error);
  }
);

// =====================================
// RAYCASTING
// =====================================

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

// Selected muscle
let selectedMuscles = [];
const originalMaterials = new Map();

let focusedMuscles = [];
const focusedMaterials = new Map();

// Highlight materials
const roleMaterials = {};
roleMaterials["antagonists"] = new THREE.MeshStandardMaterial({
  color: 0xff6666,
  emissive: 0x660000,
  emissiveIntensity: 0.4,
  roughness: 0.5,
  side: THREE.DoubleSide
});

roleMaterials["stabilizers"] = new THREE.MeshStandardMaterial({
  color: 0xeeff00,
  emissive: 0x660000,
  emissiveIntensity: 0.4,
  roughness: 0.5,
  side: THREE.DoubleSide
});

roleMaterials["synergists"] = new THREE.MeshStandardMaterial({
  color: 0x005eaa,
  emissive: 0x660000,
  emissiveIntensity: 0.4,
  roughness: 0.5,
  side: THREE.DoubleSide
});

roleMaterials["agonists"] = new THREE.MeshStandardMaterial({
  color: 0x39aa00,
  emissive: 0x660000,
  emissiveIntensity: 0.4,
  roughness: 0.5,
  side: THREE.DoubleSide
});

const normalColors = {
  agonists: 0x39aa00,
  antagonists: 0xff6666,
  synergists: 0x005eaa,
  stabilizers: 0xeeff00
};

const blueColors = {
  agonists: 0xd5ffff,
  antagonists: 0x082c53, 
  synergists: 0x87ceeb,
  stabilizers: 0x276ab3
};

let blueMode = false;

function updateRoleColors() {

  const colors = blueMode ? blueColors : normalColors;

  for (const role of Object.keys(roleMaterials)) {

    const material = roleMaterials[role];
    const color = colors[role];

    // Update the muscle's main color
    material.color.setHex(color);

    // Match emissive glow to the new color
    material.emissive.setHex(color);
    material.emissiveIntensity = 0.15;

  }

}


function updateLegend() {

  const colors = blueMode ? blueColors : normalColors;

  for (const role of Object.keys(colors)) {

    const swatch =
      document.getElementById(`swatch-${role}`);

    if (swatch) {
      swatch.style.backgroundColor =
        "#" + colors[role].toString(16).padStart(6, "0");
    }

  }

}

const blueModeButton =
  document.getElementById("blue-mode-button");

blueModeButton.addEventListener("click", () => {

  blueMode = !blueMode;

  clearFocus();

  updateRoleColors();
  updateLegend();

  blueModeButton.textContent =
    blueMode ? "Blue Mode: ON" : "Blue Mode: OFF";

  blueModeButton.setAttribute(
    "aria-pressed",
    String(blueMode)
  );

});

updateLegend();

function normalizeMuscleName(name) {
  return formatMuscleName(name)
    .toLowerCase()
    .replace(/\b(left|right)\b/g, "")
    .replace(/\b(l|r)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getMatchingMuscles(muscle) {

  const targetName = normalizeMuscleName(muscle.name);
  const matchingMuscles = [];

  model.traverse((object) => {

    if (!object.isMesh) return;

    if (normalizeMuscleName(object.name) === targetName) {
      matchingMuscles.push(object);
    }

  });

  return matchingMuscles.length > 0
    ? matchingMuscles
    : [muscle];
}



function focusMuscle(muscle) {

  const matchingMuscles = getMatchingMuscles(muscle);
  let selectedRole = null;

  // Check if this muscle group is already focused
  if (focusedMuscles.includes(muscle)) {
    clearFocus();
    return;
  }

  // Remove previous focus
  clearFocus(); 

  // Only focus muscles highlighted by the exercise
  matchingMuscles.forEach((object) => {

    if (!selectedMuscles.includes(object)) return;

    // Identify the muscle's role before cloning its material
    if (!selectedRole) {
      for (const role of [
        "agonists",
        "antagonists",
        "synergists",
        "stabilizers"
      ]) {
        if (object.material === roleMaterials[role]) {
        selectedRole = role;
        break;
      }
    }
}

    // Save the current role material
    focusedMaterials.set(object, object.material);

    // Clone material to avoid changing other muscles
    const focusMaterial = object.material.clone();

    // Darken colors!
    focusMaterial.color.multiplyScalar(0.3);

    object.material = focusMaterial;

    focusedMuscles.push(object);

  });

  // Update selection output
  const nameElement = document.getElementById("muscle-name");

  if (nameElement) {
    nameElement.textContent = formatMuscleName(muscle.name);
    if (formatMuscleName(muscle.name) == "Abdominals") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Transversus abdominis, rectus abdominis, internal and external obliques, pyramidalis";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Rotator cuff") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Infraspinatus, supraspinatus, teres minor, subscapular";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Quadriceps") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Rectus femoris, vastus lateralis, vastus medialis, vastus intermedius";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hamstrings") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Biceps femoris, semitendinosus, semimembranosus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip adductors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Adductor longus, adductor magnus, adductor brevis, adductor minimus, gracilis, pectineus, obturator externus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip abductors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Gluteus medius, gluteus minimus, tensor fasciae latae";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip flexors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Sartorius, iliacus, rectus femoris, psoas, pectineus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Wrist flexors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Flexor carpi radialis, flexor carpi ulnaris, flexor digitorum superficialis, palmaris longus, flexor digitorum profundus, pronator teres, flexor pollicis longus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Wrist extensors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Extensor carpi radialis brevis, extensor carpi radialis longus";
      nameElement.appendChild(subtitle);
    }
  }


  if (nameElement && selectedRole) {

    const roleText = document.createElement("div");
    roleText.className = "muscle-role";

    const roleNames = {
      agonists: "Agonist",
      antagonists: "Antagonist",
      synergists: "Synergist",
      stabilizers: "Stabilizer"
    };

    const colors = blueMode ? blueColors : normalColors;

    // Create the colored square
    const swatch = document.createElement("span");
    swatch.className = "color-swatch";

    swatch.style.backgroundColor =
      "#" + colors[selectedRole].toString(16).padStart(6, "0");

    // Create white role text
    const label = document.createElement("span");
    label.textContent = roleNames[selectedRole];

    roleText.appendChild(swatch);
    roleText.appendChild(label);

    nameElement.appendChild(roleText);
  }

}

function clearFocus() {

  focusedMuscles.forEach((muscle) => {

    const originalRoleMaterial = focusedMaterials.get(muscle);

    if (originalRoleMaterial) {

      const temporaryMaterial = muscle.material;

      muscle.material = originalRoleMaterial;

      temporaryMaterial.dispose();
    }

  });

  focusedMuscles = [];
  focusedMaterials.clear();

  const nameElement = document.getElementById("muscle-name");

  if (nameElement) {
    nameElement.textContent = "Click on the model to select!";
  }

}



// =====================================
// FORMAT MUSCLE NAME
// =====================================

function formatMuscleName(name) {
  let formattedName = name
    .replace(/_/g, " ")
    .trim()
    .split("Generated Mesh")[0]
    .slice(0, -2)
    .replace(/[0-9]/g, "")
    .trim();

  const customNames = {
    "external abdominal oblique": "Abdominals",
    "internal abdominal oblique": "Abdominals",
    "transversus abdominis muscle": "Abdominals",
    "pyramidalis muscle": "Abdominals",
    "ascending part of trapezius muscle": "Upper trapezius",
    "transverse part of trapezius muscle": "Middle trapezius and rhomboids",
    "rhomboid major muscle": "Middle trapezius and rhomboids",
    "descending part of trapezius muscle": "Lower trapezius",
    "infraspinatus muscle": "Rotator cuff",
    "supraspinatus muscle": "Rotator cuff",
    "teres minor muscle": "Rotator cuff",
    "subscapular muscle": "Rotator cuff",
    "rectus femoris muscle": "Quadriceps",
    "vastus lateralis muscle": "Quadriceps",
    "vastus medialis muscle": "Quadriceps",
    "vastus intermedius muscle": "Quadriceps",
    "long head of biceps femoris muscle": "Hamstrings",
    "short head of biceps femoris muscle": "Hamstrings",
    "semitendinosus muscle": "Hamstrings",
    "semimembranosus muscle": "Hamstrings",
    "clavicular part of deltoid muscle": "Anterior deltoid",
    "acromial part of deltoid muscle": "Middle/lateral deltoid",
    "scapular part of deltoid uscle": "Posterior deltoid",
    "adductor longus": "Hip adductors",
    "adductor magnus": "Hip adductors",
    "adductor brevis": "Hip adductors",
    "adductor minimus": "Hip adductors",
    "gracilis muscle": "Hip adductors",
    "pectineus muscle": "Hip adductors",
    "obturator externus": "Hip adductors",
    "gluteus medius muscle": "Hip abductors",
    "gluteus minimus muscle": "Hip abductors",
    "tensor fasciae latae": "Hip abductors",
    "gluteus maximus muscle": "Gluteus maximus",
    "soleus muscle": "Soleus",
    "brachialis muscle": "Brachialis",
    "brachioradialis muscle": "Brachioradialis",
    "sartorius muscle": "Hip flexors",
    "iliacus muscle": "Hip flexors",
    "rectus femoris": "Hip flexors",
    "psoas muscle": "Hip flexors",
    "pectineus muscle": "Hip flexors",
    "teres major muscle": "Teres major",
    "flexor carpi radialis": "Wrist flexors",
    "humeral head of flexor carpi ulnaris": "Wrist flexors", 
    "ulnar head of flexor carpi ulnaris": "Wrist flexors",
    "radial head of flexor digitorum superficialis": "Wrist flexors",
    "flexor digitorum superficialis": "Wrist flexors",
    "palmaris longus muscle": "Wrist flexors",
    "flexor digitorum profundus": "Wrist flexors",
    "superficial head of pronator teres": "Wrist flexors",
    "flexor pollicis longus": "Wrist flexors",
    "extensor carpi radialis brevis": "Wrist extensors",
    "extensor carpi radialis longus": "Wrist extensors",
    "serratus anterior muscle": "Serratus anterior",
    "tibialis anterior muscle": "Tibialis anterior"
  };

  if (formattedName.toLowerCase().includes("pectoralis")) {
    return "Pectoralis major and minor";
  };

  if (formattedName.toLowerCase().includes("gastrocnemius")) {
    return "Gastrocnemius";
  };

  if (formattedName.toLowerCase().includes("triceps")) {
    return "Triceps brachii";
  };

  if (formattedName.toLowerCase().includes("biceps brachii")) {
    return "Biceps brachii";
  };

  if (formattedName.toLowerCase().includes("latissimus dorsi")){
    return "Latissimus dorsi";
  };

  return customNames[formattedName.toLowerCase()] || formattedName;
}

// =====================================
// CLEAR SELECTION
// =====================================

function clearSelection() {

  clearFocus();

  // Restore all previously selected muscles
  selectedMuscles.forEach((muscle) => {
    muscle.material = originalMaterials.get(muscle);
  });

  selectedMuscles = [];
  originalMaterials.clear();

  const nameElement = document.getElementById("muscle-name");

  if (nameElement) {
    nameElement.textContent = "Click on the model to select!";
  }
}

// =====================================
// HIGHLIGHT EXERCISE
// =====================================

function highlightExercise(exerciseName) {

  // Restore previous muscle colors 
  clearSelection();
  
  const exercise = exercises[exerciseName];

  if (!exercise || !model) return;

  // Visit every mesh in the model
  model.traverse((object) => {
    if (!object.isMesh) return;

    const muscleName = formatMuscleName(object.name);

    for (const role of [
      "agonists",
      "antagonists",
      "synergists",
      "stabilizers"
    ]) {
      if (exercise[role].includes(muscleName)) { 

        // Save original material
        originalMaterials.set(object, object.material);

        // Apply color
        object.material = roleMaterials[role];

        // Track highlighted muscle
        selectedMuscles.push(object);
        break;
      }
    }

  });
}

const exerciseSelect = document.getElementById("exercise-select");

// Populate dropdown with exercise names
Object.keys(exercises).forEach((exerciseName) => { 
  const option = document.createElement("option");

  option.value = exerciseName;
  option.textContent = exerciseName;

  exerciseSelect.appendChild(option);
})

// Highlight muscles
exerciseSelect.addEventListener("change", (event) => {

  const exerciseName = event.target.value;

  if (exerciseName) {
    highlightExercise(exerciseName);
  } else {
    clearSelection();
  }

  updateExerciseVideo(exerciseName);

});



function updateExerciseVideo(exerciseName) {

  const videoContainer = document.getElementById("exercise-video");
  const videoPlayer = document.getElementById("exercise-video-player");
  const videoCredit = document.getElementById("video-credit");

  const exercise = exercises[exerciseName];

  // Hide video and credits if no video exists
  if (!exercise || !exercise.video) {
    videoPlayer.pause();
    videoPlayer.removeAttribute("src");
    videoPlayer.load();

    videoCredit.textContent = "";
    videoContainer.style.display = "none";
    return;
  }

  // Update video
  videoPlayer.pause();
  videoPlayer.src = exercise.video;
  videoPlayer.load();

  // Update credits
  videoCredit.textContent = exercise.videoCredit || "";

  // Display video and credits
  videoContainer.style.display = "block";
}

// =====================================
// SELECT MUSCLE
// =====================================


function selectMuscle(muscle) {

  const muscleName = formatMuscleName(muscle.name);

  // Toggle selection if already highlighted
  if (selectedMuscles.includes(muscle)) {
    clearSelection();
    return;
  }

  // Clear previous selection
  clearSelection();

  const musclesToHighlight = getMatchingMuscles(muscle);

  musclesToHighlight.forEach((object) => {

    originalMaterials.set(object, object.material);

    object.material = roleMaterials["agonists"];

    selectedMuscles.push(object);

  });

  // Update selection output
  const nameElement = document.getElementById("muscle-name");
  if (nameElement) {
    nameElement.textContent = formatMuscleName(muscle.name);
    if (formatMuscleName(muscle.name) == "Abdominals") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Transversus abdominis, rectus abdominis, internal and external obliques, pyramidalis";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Rotator cuff") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Infraspinatus, supraspinatus, teres minor, subscapular";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Quadriceps") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Rectus femoris, vastus lateralis, vastus medialis, vastus intermedius";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hamstrings") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Biceps femoris, semitendinosus, semimembranosus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip adductors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Adductor longus, adductor magnus, adductor brevis, adductor minimus, gracilis, pectineus, obturator externus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip abductors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Gluteus medius, gluteus minimus, tensor fasciae latae";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Hip flexors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Sartorius, iliacus, rectus femoris, psoas, pectineus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Wrist flexors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Flexor carpi radialis, flexor carpi ulnaris, flexor digitorum superficialis, palmaris longus, flexor digitorum profundus, pronator teres, flexor pollicis longus";
      nameElement.appendChild(subtitle);
    }
    if (formatMuscleName(muscle.name) == "Wrist extensors") { 
      const subtitle = document.createElement("div");
      subtitle.className = "muscle-subtitle";
      subtitle.textContent = "Extensor carpi radialis brevis, extensor carpi radialis longus";
      nameElement.appendChild(subtitle);
    }
  }
}

// =====================================
// CLICK DETECTION
// =====================================

let pointerStart = null;

renderer.domElement.addEventListener(
  'pointerdown',
  (event) => {

    if (event.button !== 0) return;

    pointerStart = {
      x: event.clientX,
      y: event.clientY
    };

  }
);

renderer.domElement.addEventListener(
  'pointerup',
  (event) => {

    if (!pointerStart) return;

    const distanceMoved = Math.hypot(
      event.clientX - pointerStart.x,
      event.clientY - pointerStart.y
    );

    pointerStart = null;

    // Ignore dragging
    if (distanceMoved > 5) {
      console.log(
        "Pointer movement detected; ignoring selection."
      );
      return;
    }

    if (!model) {
      console.warn("Model has not loaded yet.");
      return;
    }

    const rect =
      renderer.domElement.getBoundingClientRect();

    mouse.x =
      ((event.clientX - rect.left) / rect.width)
      * 2 - 1;

    mouse.y =
      -((event.clientY - rect.top) / rect.height)
      * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster.intersectObject(
      model,
      true
    );

    console.group("RAYCAST DEBUG");

    console.log(
      "Total intersections:",
      intersects.length
    );

    console.table(
      intersects.slice(0, 10).map((hit, index) => ({
        index: index,
        name: hit.object.name,
        distance: hit.distance,
        material: Array.isArray(hit.object.material)
          ? hit.object.material.map(m => m.name).join(", ")
          : hit.object.material?.name,
        visible: hit.object.visible
      }))
    );

    console.groupEnd();

    // Nothing clicked
    if (intersects.length === 0) {
      console.log("No mesh detected.");
      if (exerciseSelect.value) {
        clearFocus();
        const nameElement = document.getElementById("muscle-name");

        if (nameElement) {
          nameElement.textContent = "Click on the model to select!";
        }
      } else {
        clearSelection();
      }
      return;
    }

    // Closest intersected mesh
    const clickedMuscle = intersects[0].object;

    const exerciseName = exerciseSelect.value;

    if (exerciseName) {
      if (selectedMuscles.includes(clickedMuscle)) { 
        focusMuscle(clickedMuscle);
      } else {
        clearFocus();
        const nameElement = document.getElementById("muscle-name");

        if (nameElement) {
          nameElement.textContent = formatMuscleName(clickedMuscle.name);
        }
      }
    } else {
      selectMuscle(clickedMuscle);
    }
  }
);

// Reset canceled pointer
renderer.domElement.addEventListener(
  'pointercancel',
  () => {
    pointerStart = null;
  }
);

// =====================================
// ANIMATION LOOP
// =====================================

function animate() {

  requestAnimationFrame(animate);

  controls.update();

  renderer.render(scene, camera);

}

animate();

// =====================================
// WINDOW RESIZING
// =====================================

function resizeRenderer() {

  const isMobile = window.innerWidth <= 600;

  const width = window.innerWidth;

  const height = isMobile
    ? window.innerHeight * 0.55
    : window.innerHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);

}

window.addEventListener("resize", resizeRenderer);

resizeRenderer();
