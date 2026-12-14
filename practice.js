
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

let selectedHighlightRole = "agonists";

const assignedMuscleRoles = new Map();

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


function updateRoleDescription() {

  const descriptions = {
    agonists: {
      title: "Agonist",
      text: "The main muscle(s) providing force for a movement."
    },
    antagonists: {
      title: "Antagonist",
      text: "The muscle(s) that acts in direct opposition to the agonist, typically lengthening as the agonist contracts."
    },
    synergists: {
      title: "Synergist",
      text: "Muscles that assist the agonist to support the movement."
    },
    stabilizers: {
      title: "Stabilizer",
      text: "Muscles that contract isometrically (meaning, staying in a relatively fixed position and not changing their length) to stabilize torso and joints and provide a foundation for movement."
    },
    erase: {
      title: "Erase",
      text: "Click a highlighted muscle to remove its assigned role."
    }
  };

  const description = descriptions[selectedHighlightRole];
  const colors = blueMode ? blueColors : normalColors;

  const title = document.getElementById("role-description-title");
  const text = document.getElementById("role-description-text");

  if (!description || !title || !text) return;

  title.textContent = description.title;
  text.textContent = description.text;

  title.style.color = selectedHighlightRole === "erase"
    ? "#ffffff"
    : "#" + colors[selectedHighlightRole]
        .toString(16)
        .padStart(6, "0");

}


function updateActiveLegend() {

  const colors = blueMode ? blueColors : normalColors;

  document.querySelectorAll(".practice-legend-item").forEach((item) => {

    const role = item.dataset.role;
    const isActive = role === selectedHighlightRole;

    item.classList.toggle("active", isActive);
    item.setAttribute("aria-pressed", String(isActive));

    const color = role === "erase"
      ? "#aaaaaa"
      : "#" + colors[role].toString(16).padStart(6, "0");

    item.style.setProperty("--role-color", color);

  });

  updateRoleDescription();

}

document.querySelectorAll(".practice-legend-item").forEach((item) => {

  item.addEventListener("click", () => {

    // Change the role used for future muscle selections
    selectedHighlightRole = item.dataset.role;

    // Update the highlighted legend button only
    updateActiveLegend();

  });

});

updateActiveLegend();

const blueModeButton =
  document.getElementById("blue-mode-button");

blueModeButton.addEventListener("click", () => {

  clearFocus(); 
  
  blueMode = !blueMode;

  updateRoleColors();
  updateLegend();

  blueModeButton.textContent =
    blueMode ? "Blue Mode: ON" : "Blue Mode: OFF";

  blueModeButton.setAttribute(
    "aria-pressed",
    String(blueMode)
  );

  updateRoleDescription();

});

updateLegend();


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
    "serratus anterior muscle": "Serratus anterior"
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

  selectedMuscles.forEach((muscle) => {

    if (originalMaterials.has(muscle)) {
      muscle.material = originalMaterials.get(muscle);
    }

  });

  selectedMuscles = [];
  originalMaterials.clear();
  assignedMuscleRoles.clear();

  const nameElement = document.getElementById("muscle-name");

  if (nameElement) {
    nameElement.textContent = "None selected";
  }

}

// =====================================
// FOCUS AND SELECT MUSCLE
// =====================================


function clearFocus() {

  focusedMuscles.forEach((muscle) => {

    if (focusedMaterials.has(muscle)) {
      muscle.material = focusedMaterials.get(muscle);
    }

  });

  focusedMuscles = [];
  focusedMaterials.clear();

}

function focusMuscle(muscles) {

  // Restore the previously focused muscle group
  clearFocus();

  muscles.forEach((muscle) => {

    // Save the current role material
    focusedMaterials.set(muscle, muscle.material);

    // Clone it so other muscles with the same role
    // are not affected
    const focusMaterial = muscle.material.clone();

    // Darken the current role color
    focusMaterial.color.multiplyScalar(0.3);

    focusMaterial.emissive.multiplyScalar(0.3);

    muscle.material = focusMaterial;

    focusedMuscles.push(muscle);

  });
  
}


function eraseMuscle(muscles) {

  // Restore any focused muscles to their assigned colors
  clearFocus();

  muscles.forEach((muscle) => {

    // Only erase muscles that have been assigned a role
    if (!assignedMuscleRoles.has(muscle)) return;

    // Restore the original model material
    if (originalMaterials.has(muscle)) {
      muscle.material = originalMaterials.get(muscle);
    }

    // Remove the assignment
    assignedMuscleRoles.delete(muscle);
    originalMaterials.delete(muscle);

  });

  // Remove erased muscles from the selection array
  selectedMuscles = selectedMuscles.filter(
    muscle => assignedMuscleRoles.has(muscle)
  );

  // Clear the displayed muscle name
  document.getElementById("muscle-name").textContent =
    "None selected";

}


function updateMuscleInfo(muscleName) {

  const nameElement = document.getElementById("muscle-name");

  if (!nameElement) return;

  const muscleDescriptions = {
    "Abdominals": "Transversus abdominis, rectus abdominis, internal and external obliques, pyramidalis",
    "Rotator cuff": "Infraspinatus, supraspinatus, teres minor, subscapular",
    "Quadriceps": "Rectus femoris, vastus lateralis, vastus medialis, vastus intermedius",
    "Hamstrings": "Biceps femoris, semitendinosus, semimembranosus",
    "Hip adductors": "Adductor longus, adductor magnus, adductor brevis, adductor minimus, gracilis, pectineus, obturator externus",
    "Hip abductors": "Gluteus medius, gluteus minimus, tensor fasciae latae",
    "Hip flexors": "Sartorius, iliacus, rectus femoris, psoas, pectineus",
    "Wrist flexors": "Flexor carpi radialis, flexor carpi ulnaris, flexor digitorum superficialis, palmaris longus, flexor digitorum profundus, pronator teres, flexor pollicis longus",
    "Wrist extensors": "Extensor carpi radialis brevis, extensor carpi radialis longus"
  };

  // Update the displayed muscle name
  nameElement.textContent = muscleName;

  // Add the subtitle if this is a muscle group
  if (muscleDescriptions[muscleName]) {

    const subtitle = document.createElement("div");

    subtitle.className = "muscle-subtitle";
    subtitle.textContent = muscleDescriptions[muscleName];

    nameElement.appendChild(subtitle);
  }

}

function selectMuscle(muscle) {

  clearQuizFeedback();

  const muscleName = formatMuscleName(muscle.name);
  
  const normalizeName = (name) => {
    return name
      .toLowerCase()
      .replace(/\b(left|right)\b/g, "")
      .replace(/\b(l|r)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  };

  updateMuscleInfo(muscleName); 
  
  const musclesToHighlight = [];

  model.traverse((object) => {

    if (!object.isMesh) return;

    const objectName = formatMuscleName(object.name);

    if (
      normalizeName(objectName) ===
      normalizeName(muscleName)
    ) {
      musclesToHighlight.push(object);
    }

  });

  if (musclesToHighlight.length === 0) {
    musclesToHighlight.push(muscle);
  }
  
  // Erase mode: remove this muscle group's assignment
  if (selectedHighlightRole === "erase") {

    eraseMuscle(musclesToHighlight);

    return;
  } 

  // Clicking an already assigned muscle toggles focus

  if (assignedMuscleRoles.has(muscle)) {

    const currentRole = assignedMuscleRoles.get(muscle);

    // Different legend role selected:
    // Update this muscle group's assigned color

    if (currentRole !== selectedHighlightRole) {

      // Restore the previously focused muscle
      clearFocus();

      // Change this muscle group's assigned role
      musclesToHighlight.forEach((object) => {

        object.material = roleMaterials[selectedHighlightRole];

        assignedMuscleRoles.set(object, selectedHighlightRole);

      });

      // Automatically focus the recolored muscle group
      focusMuscle(musclesToHighlight);

    } else {

      // Same role: toggle focus
      const alreadyFocused = focusedMuscles.includes(muscle);

      if (alreadyFocused) {
        clearFocus();
      } else {
        focusMuscle(musclesToHighlight);
      }

    }

    updateMuscleInfo(muscleName);

    return;
  }

  // Remove any previous focus before assigning a new muscle
  clearFocus();

  // Assign the currently selected role to this muscle group
  musclesToHighlight.forEach((object) => {

    if (!originalMaterials.has(object)) {
      originalMaterials.set(object, object.material);
    }

    object.material = roleMaterials[selectedHighlightRole];

    assignedMuscleRoles.set(object, selectedHighlightRole);

    if (!selectedMuscles.includes(object)) {
      selectedMuscles.push(object);
    }

  });

  // Focus the entire group AFTER assigning all materials
  focusMuscle(musclesToHighlight);
}

// =====================================
// PRACTICE QUIZ
// =====================================

const quizRoles = [
  "agonists",
  "antagonists",
  "synergists",
  "stabilizers"
];

const roleNames = {
  agonists: "agonist(s)",
  antagonists: "antagonist(s)",
  synergists: "synergist(s)",
  stabilizers: "stabilizer(s)"
};

const questions = [];

let currentQuestionIndex = 0;

let allRolesMode = false;

const quizModeButton =
  document.getElementById("quiz-mode-button");

const questionElement =
  document.getElementById("quiz-question");

const quizFeedback =
  document.getElementById("quiz-feedback");

const submitButton =
  document.getElementById("submit-answer");

const nextButton =
  document.getElementById("next-question");


// =====================================
// GENERATE QUESTIONS
// =====================================

function generateQuestions() {

  questions.length = 0;

  Object.entries(exercises).forEach(
    ([exerciseName, exercise]) => {

      const availableRoles = quizRoles.filter(
        role =>
          Array.isArray(exercise[role]) &&
          exercise[role].length > 0
      );

      if (availableRoles.length === 0) return;

      if (allRolesMode) {

        questions.push({
          exercise: exerciseName,
          role: "all"
        });

      } else {

        availableRoles.forEach((role) => {

          questions.push({
            exercise: exerciseName,
            role: role
          });

        });

      }

    }
  );

}

// =====================================
// SHUFFLE QUESTIONS
// =====================================

function shuffleQuestions() {

  for (let i = questions.length - 1; i > 0; i--) {

    const j = Math.floor(Math.random() * (i + 1));

    [questions[i], questions[j]] =
      [questions[j], questions[i]];

  }

}


// =====================================
// NORMALIZE MUSCLE NAMES
// =====================================

function normalizeAnswer(name) {

  return name
    .toLowerCase()
    .replace(/\b(left|right)\b/g, "")
    .replace(/\b(l|r)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

}


// =====================================
// CLEAR QUIZ FEEDBACK
// =====================================

function clearQuizFeedback() {

  quizFeedback.textContent = "";
  quizFeedback.className = "";

}


// =====================================
// LOAD QUESTION
// =====================================

function loadQuestion() {

  clearSelection();
  clearQuizFeedback();

  const hintElement =
    document.getElementById("quiz-hint");

  if (questions.length === 0) {

    questionElement.textContent =
      "No practice questions available.";

    hintElement.textContent = "";

    submitButton.disabled = true;
    nextButton.disabled = true;

    return;

  }

  const question = questions[currentQuestionIndex];

  const exercise = exercises[question.exercise];

  const exerciseName = question.exercise.toLowerCase();

  const article = /^[aeiou]/i.test(exerciseName)
    ? "an"
    : "a";

  if (question.role === "all") {

    questionElement.textContent =
      `Identify all muscle roles for ${article} ${exerciseName}.`;

    // Generate a separate hint for each role
    const hints = quizRoles.map((role) => {

      const count = new Set(
        (exercise[role] || []).map(normalizeAnswer)
      ).size;

      const roleName =
        role.charAt(0).toUpperCase() + role.slice(1);

      return `${roleName}: ${count}`;

    });

    hintElement.textContent =
      "Hint: " + hints.join(" | ");

    selectedHighlightRole = "agonists";

  } else {

    questionElement.textContent =
      `What muscle(s) serve as the ${roleNames[question.role]} for ${article} ${exerciseName}?`;

    const answerCount = new Set(
      exercise[question.role].map(normalizeAnswer)
    ).size;

    hintElement.textContent =
      answerCount === 1
        ? "Hint: There is 1."
        : `Hint: There are ${answerCount}.`;

    selectedHighlightRole = question.role;

  }

  updateActiveLegend();

  submitButton.disabled = false;
  nextButton.disabled = false;

}


// =====================================
// SUBMIT ANSWER
// =====================================

function addMistakeHints(question, correctAnswers, userAnswers) {

  // Check whether agonists and antagonists have been confused
  if (question.role === "all") {

    const agonistAsAntagonist = [...correctAnswers.values()].some(
      answer =>
        answer.role === "agonists" &&
        userAnswers.has(`antagonists:${normalizeAnswer(answer.name)}`)
    );

    const antagonistAsAgonist = [...correctAnswers.values()].some(
      answer =>
        answer.role === "antagonists" &&
        userAnswers.has(`agonists:${normalizeAnswer(answer.name)}`)
    );

    if (agonistAsAntagonist && antagonistAsAgonist) {
      addAnswerDetail(
        "Recheck the definitions of agonists and antagonists!",
        true
      );
    }
  }

  // Find required muscles that were not selected at all
  const selectedNames = new Set(
    [...userAnswers.values()].map(answer =>
      normalizeAnswer(answer.name)
    )
  );

  const missingNames = new Set(
    [...correctAnswers.values()]
      .map(answer => normalizeAnswer(answer.name))
      .filter(name => !selectedNames.has(name))
  );

  // Muscle location hints
  if (missingNames.has("levator scapulae")) {
    addAnswerDetail(
      "Levator scapulae: Check the side of the neck!",
      true
    );
  }

  if (missingNames.has("serratus anterior")) {
    addAnswerDetail(
      "Serratus anterior: Check the side of the torso under the armpit!",
      true
    );
  }

  // Exercise-specific hints
  if (
    question.exercise.toLowerCase().includes("shoulder press") &&
    missingNames.has("gluteus maximus")
  ) {
    addAnswerDetail(
      "Glutes: Remember that the exercise is standing!",
      true
    );
  }

  if (
    /pull[\s-]?up/i.test(question.exercise) &&
    (question.role === "agonists" || question.role === "all") &&
    userAnswers.has("agonists:biceps brachii") &&
    !correctAnswers.has("agonists:biceps brachii")
  ) {
    addAnswerDetail(
      "You might be confusing a pull-up with a chin-up.",
      true
    );
  }
  if (question.role === "agonists" || question.role === "all") {

    const exerciseName = question.exercise.toLowerCase();

    const isHammerCurl = exerciseName.includes("hammer curl");
    const isBicepCurl = /biceps?\s+curl/i.test(exerciseName);

    const bicepsSelected = userAnswers.has("agonists:biceps brachii");
    const brachialisSelected = userAnswers.has("agonists:brachialis");
    const brachioradialisSelected = userAnswers.has("agonists:brachioradialis");

    if (
      (isHammerCurl && bicepsSelected) ||
      (isBicepCurl && (brachialisSelected || brachioradialisSelected))
    ) {
      addAnswerDetail(
        "You might be confusing standard and hammer curls.",
        true
      );
    }
  }
}

function submitAnswer() {

  if (questions.length === 0 || !model) return;

  const question = questions[currentQuestionIndex];

  const exercise = exercises[question.exercise];

  const requiredRoles = question.role === "all"
    ? quizRoles
    : [question.role];

  const correctAnswers = new Map();
  const userAnswers = new Map();

  // Generate the correct muscle-role combinations
  requiredRoles.forEach((role) => {

    (exercise[role] || []).forEach((name) => {

      const key = `${role}:${normalizeAnswer(name)}`;

      correctAnswers.set(key, {
        name: name,
        role: role
      });

    });

  });

  // Collect the user's muscle-role combinations
  selectedMuscles.forEach((muscle) => {

    const name = formatMuscleName(muscle.name);
    const role = assignedMuscleRoles.get(muscle);

    if (!role) return;

    const key = `${role}:${normalizeAnswer(name)}`;

    userAnswers.set(key, {
      name: name,
      role: role
    });

  });

  // Find correct selections
  const correctCount = [...userAnswers.keys()]
    .filter(key => correctAnswers.has(key))
    .length;

  // Find missing selections
  const missing = [...correctAnswers.entries()]
    .filter(([key]) => !userAnswers.has(key))
    .map(([key, answer]) => answer);

  // Find incorrect selections
  const incorrect = [...userAnswers.entries()]
    .filter(([key]) => !correctAnswers.has(key))
    .map(([key, answer]) => answer);

  const isCorrect =
    missing.length === 0 &&
    incorrect.length === 0;

  const isAlmostCorrect =
    !isCorrect && correctCount > 0;

  clearQuizFeedback();

  // Display result
  if (isCorrect) {

    quizFeedback.textContent = "✓ Correct!";
    quizFeedback.className = "correct";

  } else if (isAlmostCorrect) {

    quizFeedback.textContent = "Almost there!";
    quizFeedback.className = "almost";

  } else {

    quizFeedback.textContent = "✕ Incorrect";
    quizFeedback.className = "incorrect";

  }

  // Display detailed feedback for each role
  if (!isCorrect) {

    quizRoles.forEach((role) => {

      const roleName =
        role.charAt(0).toUpperCase() + role.slice(1);

      const missingMuscles = missing
        .filter(answer => answer.role === role)
        .map(answer => answer.name);

      const incorrectMuscles = incorrect
        .filter(answer => answer.role === role)
        .map(answer => answer.name);

      if (missingMuscles.length > 0) {

        addAnswerDetail(
          `Missing ${role}: ${missingMuscles.join(", ")}`
        );

      }

      if (incorrectMuscles.length > 0) {

        addAnswerDetail(
          `Incorrect ${role}: ${incorrectMuscles.join(", ")}`
        );

      }

    });

  }

  if (!isCorrect) {
    addMistakeHints(question, correctAnswers, userAnswers);
  }

}


// =====================================
// DISPLAY ANSWER DETAILS
// =====================================

function addAnswerDetail(message, isHint = false) {
  const detail = document.createElement("div");

  detail.className = "quiz-answer-details";

  if (isHint) {
    detail.classList.add("quiz-extra-hint");
  }

  detail.textContent = message;
  quizFeedback.appendChild(detail);
}


// =====================================
// NEXT QUESTION
// =====================================

function nextQuestion() {

  if (questions.length === 0) return;

  currentQuestionIndex++;

  // Reshuffle after completing all questions
  if (currentQuestionIndex >= questions.length) {

    shuffleQuestions();

    currentQuestionIndex = 0;

  }

  loadQuestion();

}


// =====================================
// QUIZ BUTTON LISTENERS
// =====================================

submitButton.addEventListener("click", submitAnswer);

nextButton.addEventListener("click", nextQuestion);

quizModeButton.addEventListener("click", () => {

  allRolesMode = !allRolesMode;

  quizModeButton.innerHTML = allRolesMode
    ? "Switch Quiz Mode<br><br>(Current Mode: All Roles)"
    : "Switch Quiz Mode<br><br>(Current Mode: Single Role)";

  quizModeButton.classList.toggle(
    "active",
    allRolesMode
  );

  quizModeButton.setAttribute(
    "aria-pressed",
    String(allRolesMode)
  );

  // Rebuild the question bank
  currentQuestionIndex = 0;

  generateQuestions();
  shuffleQuestions();
  loadQuestion();

});


// =====================================
// INITIALIZE QUIZ
// =====================================

generateQuestions();

shuffleQuestions();

loadQuestion();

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

    // Closest intersected mesh
    const clickedMuscle = intersects[0].object;

    console.log(
      "Closest intersected object:",
      clickedMuscle.name
    );

    selectMuscle(clickedMuscle);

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

window.addEventListener('resize', () => {

  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

});
