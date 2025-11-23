
const form = document.getElementById('regForm');
const mouseToggle = document.getElementById('mouseToggle');
const sections = form.querySelectorAll('.form-section');
const allInputs = form.querySelectorAll('input[data-section]');

// Voice control variables
let recognition = null;
let isListening = false;
let currentVoiceField = null;
let speechSynthesis = window.speechSynthesis;

// Map variables
let map = null;
let userMarker = null;
let userLocation = null;

// Toggle mouse interaction
mouseToggle.addEventListener('change', (e) => {
  if (e.target.checked) {
    form.classList.remove('keyboard-only');
    form.classList.add('mouse-enabled');
  } else {
    form.classList.remove('mouse-enabled');
    form.classList.add('keyboard-only');
  }
});

// Section-wise enhancements
function initSectionEnhancements() {
  sections.forEach((section, index) => {
    const sectionInputs = section.querySelectorAll('input[data-section], select[data-section]');
    const sectionNumber = section.dataset.section;
    
    // Section activation on focus
    sectionInputs.forEach(field => {
      field.addEventListener('focus', () => {
        activateSection(sectionNumber);
      });
      
      // Real-time validation
      if (field.tagName === 'INPUT') {
        field.addEventListener('input', () => {
          validateField(field);
          updateSectionProgress(sectionNumber);
          updateFormProgress();
        });
      } else if (field.tagName === 'SELECT') {
        field.addEventListener('change', () => {
          // Immediately clear error when select changes
          const errorElement = document.getElementById(`${field.id}-error`);
          if (errorElement && field.value && field.value.trim() !== '') {
            errorElement.textContent = '';
            field.setAttribute('aria-invalid', 'false');
            field.classList.remove('error');
          }
          validateField(field);
          updateSectionProgress(sectionNumber);
          updateFormProgress();
        });
      }
      
      field.addEventListener('blur', () => {
        validateField(field);
        updateSectionProgress(sectionNumber);
        updateFormProgress();
      });
    });
    
    // Section title keyboard navigation
    const sectionTitle = section.querySelector('.section-title');
    if (sectionTitle) {
      sectionTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const firstField = section.querySelector('input, select');
          if (firstField) firstField.focus();
        }
      });
    }
  });
}

// Activate section
function activateSection(sectionNumber) {
  sections.forEach(section => {
    section.classList.remove('active');
  });
  const activeSection = form.querySelector(`[data-section="${sectionNumber}"]`);
  if (activeSection) {
    activeSection.classList.add('active');
  }
}

// Validate individual field (works for both input and select)
function validateField(field) {
  if (!field) return;
  
  const errorElement = document.getElementById(`${field.id}-error`);
  const section = field.closest('.form-section');
  
  // Check if field is valid (works for both input and select)
  let isValid = false;
  const hasValue = field.value && field.value.trim() !== '';
  
  if (field.tagName === 'SELECT') {
    isValid = hasValue;
  } else if (field.tagName === 'INPUT') {
    // For input fields, check validity API first, then fallback to value check
    if (field.validity) {
      isValid = field.validity.valid;
    } else {
      // Fallback: if required, must have value; if not required, any value is valid
      isValid = field.required ? hasValue : true;
    }
  } else {
    isValid = hasValue;
  }
  
  if (isValid) {
    // Clear error
    if (errorElement) {
      errorElement.textContent = '';
    }
    field.setAttribute('aria-invalid', 'false');
    field.classList.remove('error');
  } else {
    // Show error
    let errorMessage = '';
    if (field.tagName === 'SELECT') {
      if (field.required && !hasValue) {
        errorMessage = 'This field is required';
      }
    } else if (field.tagName === 'INPUT') {
      if (field.validity) {
        if (field.validity.valueMissing) {
          errorMessage = 'This field is required';
        } else if (field.validity.tooShort) {
          errorMessage = `Minimum ${field.minLength} characters required`;
        } else if (field.validity.typeMismatch && field.type === 'email') {
          errorMessage = 'Please enter a valid email address';
        } else if (field.validity.patternMismatch) {
          errorMessage = 'Please enter a valid format';
        }
      } else if (field.required && !hasValue) {
        errorMessage = 'This field is required';
      }
    }
    
    if (errorElement) {
      errorElement.textContent = errorMessage;
    }
    field.setAttribute('aria-invalid', 'true');
    field.classList.add('error');
    
    // Voice feedback for errors
    if (isListening && hasValue && document.activeElement === field) {
      const fieldLabel = field.getAttribute('data-voice-label') || field.id;
      speak(`Error in ${fieldLabel}: ${errorMessage}`);
    }
  }
  
  // Update section status (which will handle section error class)
  updateSectionStatus(section);
}

// Update section progress
function updateSectionProgress(sectionNumber) {
  const section = form.querySelector(`[data-section="${sectionNumber}"]`);
  if (!section) return;
  
  const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
  const completed = Array.from(sectionFields).filter(field => {
    if (field.readOnly) {
      // For readonly fields, just check if they have a value
      return field.value && field.value.trim() !== '';
    }
    if (field.tagName === 'SELECT') {
      return field.value && field.value.trim() !== '';
    }
    return field.validity.valid && field.value;
  }).length;
  const total = sectionFields.length;
  
  const progressElement = section.querySelector('.section-progress .completed');
  if (progressElement) {
    progressElement.textContent = completed;
  }
  
  updateSectionStatus(section);
}

// Update section status
function updateSectionStatus(section) {
  const statusElement = section.querySelector('.section-status');
  if (!statusElement) return;
  
  const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
  const completed = Array.from(sectionFields).filter(field => {
    if (field.readOnly) {
      return field.value && field.value.trim() !== '';
    }
    if (field.tagName === 'SELECT') {
      return field.value && field.value.trim() !== '';
    }
    return field.validity.valid && field.value;
  }).length;
  
  // Only show error if there are fields with actual validation errors (have values but are invalid)
  // Don't show error just because required fields are empty
  const hasErrors = Array.from(sectionFields).some(field => {
    if (field.readOnly) return false; // Readonly fields don't have validation errors
    
    // Check if field has an error message displayed
    const errorElement = document.getElementById(`${field.id}-error`);
    const hasErrorMessage = errorElement && errorElement.textContent.trim() !== '';
    
    if (hasErrorMessage) {
      return true;
    }
    
    // Also check for fields that have values but are invalid
    if (field.tagName === 'SELECT') {
      // For selects, only error if required and empty (but we already check error message above)
      return false;
    }
    
    // For inputs, check if they have a value but are invalid
    if (field.value && field.value.trim() !== '') {
      if (field.validity) {
        return !field.validity.valid;
      }
    }
    
    return false;
  });
  
  const previousStatus = statusElement.textContent;
  
  statusElement.className = 'section-status';
  section.classList.remove('completed', 'error');
  
  if (hasErrors) {
    statusElement.textContent = 'Error';
    statusElement.classList.add('error');
    section.classList.add('error');
  } else if (completed === sectionFields.length && completed > 0) {
    statusElement.textContent = 'Complete';
    statusElement.classList.add('completed');
    section.classList.add('completed');
    
    // Voice feedback when section is completed
    if (isListening && previousStatus !== 'Complete') {
      const sectionTitle = section.querySelector('.section-title')?.textContent || 'section';
      speak(`${sectionTitle} is now complete.`);
    }
  } else {
    statusElement.textContent = 'Pending';
    statusElement.classList.add('pending');
  }
}

// Update overall form progress
function updateFormProgress() {
  // Count all inputs and selects including location fields (readonly fields count if they have values)
  const allFormFields = form.querySelectorAll('input[data-section], select[data-section]');
  const totalCompleted = Array.from(allFormFields).filter(field => {
    if (field.readOnly) {
      // For readonly fields, just check if they have a value
      return field.value && field.value.trim() !== '';
    }
    if (field.tagName === 'SELECT') {
      return field.value && field.value.trim() !== '';
    }
    return field.validity.valid && field.value;
  }).length;
  
  const totalFields = allFormFields.length;
  const totalProgress = form.querySelector('.total-completed');
  if (totalProgress) {
    totalProgress.textContent = totalCompleted;
  }
  
  // Update GUI progress bar
  updateGUIProgressBar(totalCompleted, totalFields);
  
  // Update nav button states
  updateNavButtonStates();
  
  // Update wizard UI if active
  if (form.classList.contains('wizard-mode')) {
    updateWizardUI();
  }
}

// Update GUI Progress Bar
function updateGUIProgressBar(completed, total) {
  const progressFill = document.getElementById('progressFill');
  const progressPercentage = document.getElementById('progressPercentage');
  
  if (progressFill && progressPercentage) {
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    progressFill.style.width = `${percentage}%`;
    progressPercentage.textContent = `${percentage}%`;
  }
}

// Password strength indicator
function initPasswordStrength() {
  const passwordInput = document.getElementById('password');
  const strengthIndicator = document.getElementById('password-strength');
  
  if (!passwordInput || !strengthIndicator) return;
  
  passwordInput.addEventListener('input', () => {
    const password = passwordInput.value;
    let strength = 'weak';
    let strengthText = '';
    
    if (password.length === 0) {
      strengthIndicator.className = 'password-strength';
      strengthIndicator.textContent = '';
      return;
    }
    
    if (password.length >= 6) {
      const hasLetter = /[a-zA-Z]/.test(password);
      const hasNumber = /[0-9]/.test(password);
      const hasSpecial = /[^a-zA-Z0-9]/.test(password);
      
      if (hasLetter && hasNumber && hasSpecial && password.length >= 8) {
        strength = 'strong';
        strengthText = 'Strong password';
      } else if ((hasLetter && hasNumber) || (hasLetter && hasSpecial) || (hasNumber && hasSpecial)) {
        strength = 'medium';
        strengthText = 'Medium strength';
      } else {
        strength = 'weak';
        strengthText = 'Weak password';
      }
    } else {
      strength = 'weak';
      strengthText = 'Too short';
    }
    
    strengthIndicator.className = `password-strength ${strength}`;
    strengthIndicator.setAttribute('aria-label', strengthText);
  });
}

// Toggle password visibility
function initPasswordToggle() {
  const toggleBtn = document.querySelector('.toggle-password');
  const passwordInput = document.getElementById('password');
  
  if (!toggleBtn || !passwordInput) return;
  
  toggleBtn.addEventListener('click', () => {
    const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
    passwordInput.setAttribute('type', type);
    toggleBtn.querySelector('.toggle-icon').textContent = type === 'password' ? '👁️' : '🙈';
    toggleBtn.setAttribute('aria-label', type === 'password' ? 'Show password' : 'Hide password');
  });
  
  toggleBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleBtn.click();
    }
  });
}

// Form submission with section validation
form.addEventListener('submit', e => {
  e.preventDefault();
  
  // First, validate all fields to ensure current state
  sections.forEach(section => {
    const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
    sectionFields.forEach(field => {
      validateField(field);
    });
  });
  
  // Then check if form is valid
  let isValid = true;
  const invalidFields = [];
  
  sections.forEach(section => {
    const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
    sectionFields.forEach(field => {
      let fieldValid = false;
      const hasValue = field.value && field.value.trim() !== '';
      
      if (field.tagName === 'SELECT') {
        fieldValid = hasValue;
      } else if (field.tagName === 'INPUT') {
        if (field.validity) {
          fieldValid = field.validity.valid;
        } else {
          fieldValid = field.required ? hasValue : true;
        }
      }
      
      if (!fieldValid) {
        isValid = false;
        invalidFields.push(field);
      }
    });
  });
  
  // Also validate guidance checkboxes
  const guidanceCheckboxes = document.querySelectorAll('input[name="guidance"]');
  const guidanceError = document.getElementById('guidanceNeeds-error');
  const guidanceChecked = Array.from(guidanceCheckboxes).some(cb => cb.checked);
  if (!guidanceChecked) {
    isValid = false;
    if (guidanceError) {
      guidanceError.textContent = 'Please select at least one area where you need guidance.';
    }
    activateSection('10');
  }
  
  if (isValid) {
    alert('🌾 Thank you! Your agriculture information has been submitted successfully to AgriPulse Pakistan. We will provide you with guidance and support based on your responses.');
    // Reset form
    form.reset();
    sections.forEach(section => {
      section.classList.remove('active', 'completed', 'error');
      const statusElement = section.querySelector('.section-status');
      if (statusElement) {
        statusElement.textContent = 'Pending';
        statusElement.className = 'section-status pending';
      }
      // Clear all error messages
      section.querySelectorAll('.field-error').forEach(err => {
        err.textContent = '';
      });
    });
    updateFormProgress();
    const firstField = form.querySelector('input, select');
    if (firstField) firstField.focus();
  } else {
    alert('Please fix the errors in the form before submitting.');
    // Focus on first invalid field
    if (invalidFields.length > 0) {
      const firstInvalid = invalidFields[0];
      firstInvalid.focus();
      activateSection(firstInvalid.dataset.section);
      // Scroll to the field
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      const firstField = form.querySelector('input, select');
      if (firstField) firstField.focus();
    }
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  // Escape key to reset form
  if (e.key === 'Escape' && document.activeElement.tagName !== 'INPUT') {
    if (isListening) {
      stopVoiceControl();
    } else {
      form.reset();
      sections.forEach(section => {
        section.classList.remove('active', 'completed', 'error');
        const statusElement = section.querySelector('.section-status');
        if (statusElement) {
          statusElement.textContent = 'Pending';
          statusElement.className = 'section-status pending';
        }
        section.querySelectorAll('.field-error').forEach(err => err.textContent = '');
      });
      updateFormProgress();
      const firstInput = form.querySelector('input');
      if (firstInput) firstInput.focus();
    }
  }
  
  // Ctrl/Cmd + V to toggle voice control
  if ((e.ctrlKey || e.metaKey) && e.key === 'v' && !e.shiftKey) {
    e.preventDefault();
    const voiceToggle = document.getElementById('voiceToggle');
    if (voiceToggle && !voiceToggle.disabled) {
      voiceToggle.click();
    }
  }
  
  // Ctrl/Cmd + Arrow keys for section navigation
  if ((e.ctrlKey || e.metaKey) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const currentInput = document.activeElement;
    if (currentInput && currentInput.hasAttribute('data-section')) {
      const currentSection = parseInt(currentInput.dataset.section);
      let targetSection;
      
      if (e.key === 'ArrowDown') {
        targetSection = currentSection < sections.length ? currentSection + 1 : 1;
      } else {
        targetSection = currentSection > 1 ? currentSection - 1 : sections.length;
      }
      
      const targetSectionElement = form.querySelector(`[data-section="${targetSection}"]`);
      if (targetSectionElement) {
        const firstInput = targetSectionElement.querySelector('input');
        if (firstInput) {
          firstInput.focus();
          activateSection(targetSection);
        }
      }
    }
  }
});

// Enhanced keyboard navigation
const inputs = form.querySelectorAll('input, button');
inputs.forEach((input) => {
  input.addEventListener('focus', () => {
    input.style.boxShadow = '0 0 0 3px rgba(108, 143, 230, 0.3)';
    if (input.hasAttribute('data-section')) {
      activateSection(input.dataset.section);
    }
  });
  
  input.addEventListener('blur', () => {
    input.style.boxShadow = '';
  });
});

// Voice Control Functions
function initVoiceControl() {
  // Check browser support
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  
  if (!SpeechRecognition) {
    const voiceToggle = document.getElementById('voiceToggle');
    if (voiceToggle) {
      voiceToggle.disabled = true;
      voiceToggle.innerHTML = '<span class="voice-icon">🎤</span><span class="voice-label">Voice Control (Not Supported)</span>';
    }
    return;
  }
  
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = 'en-US';
  
  recognition.onstart = () => {
    isListening = true;
    updateVoiceUI(true);
    speak('Voice control activated. You can now use voice commands.');
  };
  
  recognition.onresult = (event) => {
    const lastResult = event.results.length - 1;
    const transcript = event.results[lastResult][0].transcript.trim().toLowerCase();
    
    handleVoiceCommand(transcript);
  };
  
  recognition.onerror = (event) => {
    console.error('Speech recognition error:', event.error);
    if (event.error === 'no-speech') {
      // Silently continue listening
      return;
    }
    if (event.error === 'not-allowed') {
      speak('Microphone permission denied. Please enable microphone access.');
      stopVoiceControl();
    }
  };
  
  recognition.onend = () => {
    if (isListening) {
      // Restart recognition if it was intentionally listening
      try {
        recognition.start();
      } catch (e) {
        // Recognition already started or error
      }
    }
  };
  
  // Voice toggle button
  const voiceToggle = document.getElementById('voiceToggle');
  if (voiceToggle) {
    voiceToggle.addEventListener('click', () => {
      if (isListening) {
        stopVoiceControl();
      } else {
        startVoiceControl();
      }
    });
    
    voiceToggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        voiceToggle.click();
      }
    });
  }
}

function startVoiceControl() {
  if (!recognition) return;
  
  try {
    recognition.start();
  } catch (e) {
    if (e.message.includes('already started')) {
      // Already listening
    } else {
      console.error('Error starting recognition:', e);
    }
  }
}

function stopVoiceControl() {
  if (!recognition) return;
  
  isListening = false;
  currentVoiceField = null;
  recognition.stop();
  updateVoiceUI(false);
  speak('Voice control deactivated.');
}

function updateVoiceUI(listening) {
  const voiceToggle = document.getElementById('voiceToggle');
  const voiceStatus = document.getElementById('voiceStatus');
  const voiceCommandsHint = document.getElementById('voiceCommandsHint');
  
  if (voiceToggle) {
    if (listening) {
      voiceToggle.classList.add('listening');
      if (voiceStatus) {
        voiceStatus.textContent = 'Listening...';
        voiceStatus.classList.add('listening');
      }
      if (voiceCommandsHint) {
        voiceCommandsHint.style.display = 'block';
      }
    } else {
      voiceToggle.classList.remove('listening');
      if (voiceStatus) {
        voiceStatus.textContent = 'Off';
        voiceStatus.classList.remove('listening');
      }
      if (voiceCommandsHint) {
        voiceCommandsHint.style.display = 'none';
      }
    }
  }
}

function handleVoiceCommand(transcript) {
  console.log('Voice command:', transcript);
  
  // Stop listening command
  if (transcript.includes('stop listening') || transcript.includes('stop voice')) {
    stopVoiceControl();
    return;
  }
  
  // If currently filling a field, treat as input
  if (currentVoiceField) {
    fillFieldWithVoice(currentVoiceField, transcript);
    return;
  }
  
  // Navigation commands
  if (transcript.includes('go to') || transcript.includes('navigate to')) {
    const sectionName = extractSectionName(transcript);
    navigateToSection(sectionName);
    return;
  }
  
  // Location commands
  if (transcript.includes('get location') || transcript.includes('get my location') || transcript.includes('find location')) {
    getCurrentLocation();
    return;
  }
  
  if (transcript.includes('show location') || transcript.includes('show map')) {
    const locationSection = form.querySelector('[data-section="4"]');
    if (locationSection) {
      const mapContainer = locationSection.querySelector('#map');
      if (mapContainer) {
        mapContainer.focus();
        activateSection('4');
        speak('Location section focused. Press Enter on Get My Location button to find your location.');
      }
    }
    return;
  }
  
  // Feedback commands
  if (transcript.includes('feedback') || transcript.includes('provide feedback') || transcript.includes('give feedback')) {
    const feedbackLink = document.getElementById('feedbackLink');
    if (feedbackLink) {
      speak('Opening feedback form.');
      feedbackLink.click();
    }
    return;
  }
  
  // Field commands
  if (transcript.includes('fill') || transcript.includes('enter') || transcript.includes('type')) {
    const fieldName = extractFieldName(transcript);
    const field = findFieldByName(fieldName);
    if (field) {
      currentVoiceField = field;
      field.focus();
      speak(`Please speak the ${fieldName} value.`);
    } else {
      speak(`Field ${fieldName} not found.`);
    }
    return;
  }
  
  // Read current field
  if (transcript.includes('read field') || transcript.includes('what field')) {
    const activeElement = document.activeElement;
    if (activeElement && activeElement.tagName === 'INPUT') {
      readFieldInfo(activeElement);
    } else {
      speak('No field is currently focused.');
    }
    return;
  }
  
  // Next/Previous field navigation
  if (transcript.includes('next field')) {
    navigateToNextField();
    return;
  }
  
  if (transcript.includes('previous field') || transcript.includes('prev field')) {
    navigateToPreviousField();
    return;
  }
  
  // Form actions
  if (transcript.includes('submit form') || transcript.includes('submit')) {
    form.dispatchEvent(new Event('submit'));
    return;
  }
  
  if (transcript.includes('reset form') || transcript.includes('reset')) {
    form.reset();
    speak('Form has been reset.');
    return;
  }
  
  // Start voice input (alternative activation)
  if (transcript.includes('start voice') || transcript.includes('enable voice')) {
    if (!isListening) {
      startVoiceControl();
    }
    return;
  }
}

function extractSectionName(transcript) {
  const sectionNames = {
    'farmer': '1',
    'farmer information': '1',
    'farm location': '2',
    'location': '2',
    'farm type': '3',
    'land ownership': '3',
    'crops': '4',
    'crops grown': '4',
    'livestock': '5',
    'cattle': '5',
    'irrigation': '6',
    'water': '6',
    'fertilizer': '7',
    'pesticide': '7',
    'yield': '8',
    'production': '8',
    'challenges': '9',
    'issues': '9',
    'guidance': '10',
    'awareness': '10',
    'submit': '11',
    'actions': '11'
  };
  
  for (const [name, number] of Object.entries(sectionNames)) {
    if (transcript.includes(name)) {
      return number;
    }
  }
  return null;
}

function extractFieldName(transcript) {
  const fieldNames = {
    'full name': 'fullname',
    'name': 'fullname',
    'email': 'email',
    'password': 'password',
    'date of birth': 'dob',
    'birthday': 'dob',
    'dob': 'dob',
    'latitude': 'latitude',
    'longitude': 'longitude',
    'address': 'address'
  };
  
  for (const [name, id] of Object.entries(fieldNames)) {
    if (transcript.includes(name)) {
      return id;
    }
  }
  return null;
}

function findFieldByName(fieldName) {
  return document.getElementById(fieldName);
}

function navigateToSection(sectionName) {
  if (!sectionName) {
    speak('Section not recognized. Available sections are: Personal Information, Security, Additional Details, and Form Actions.');
    return;
  }
  
  const section = form.querySelector(`[data-section="${sectionName}"]`);
  if (section) {
    const firstInput = section.querySelector('input');
    if (firstInput) {
      firstInput.focus();
      activateSection(sectionName);
      const sectionTitle = section.querySelector('.section-title')?.textContent || 'section';
      speak(`Navigated to ${sectionTitle}.`);
    }
  }
}

function fillFieldWithVoice(field, transcript) {
  // Clean up the transcript (remove command words)
  let value = transcript
    .replace(/fill|enter|type|the|value|is|equals|equal/g, '')
    .trim();
  
  // Special handling for email
  if (field.type === 'email') {
    // Replace "at" with @
    value = value.replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.');
  }
  
  // Special handling for date
  if (field.type === 'date') {
    // Try to parse date from voice
    const dateMatch = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dateMatch) {
      const [, month, day, year] = dateMatch;
      value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  }
  
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  validateField(field);
  
  const fieldLabel = field.getAttribute('data-voice-label') || field.id;
  speak(`${fieldLabel} set to ${value}.`);
  
  currentVoiceField = null;
}

function readFieldInfo(field) {
  const label = field.closest('.row').querySelector('label')?.textContent || field.id;
  const value = field.value || 'empty';
  const hint = field.getAttribute('aria-describedby') 
    ? document.getElementById(field.getAttribute('aria-describedby').split(' ')[0])?.textContent 
    : '';
  const error = document.getElementById(`${field.id}-error`)?.textContent;
  
  let message = `${label}. Current value: ${value}.`;
  if (hint) message += ` Hint: ${hint}.`;
  if (error) message += ` Error: ${error}.`;
  
  speak(message);
}

function navigateToNextField() {
  const currentInput = document.activeElement;
  if (currentInput && currentInput.tagName === 'INPUT') {
    const inputs = Array.from(allInputs);
    const currentIndex = inputs.indexOf(currentInput);
    if (currentIndex < inputs.length - 1) {
      inputs[currentIndex + 1].focus();
      const label = inputs[currentIndex + 1].getAttribute('data-voice-label') || inputs[currentIndex + 1].id;
      speak(`Moved to ${label} field.`);
    } else {
      speak('You are on the last field.');
    }
  } else {
    const firstInput = allInputs[0];
    if (firstInput) {
      firstInput.focus();
      speak('Moved to first field.');
    }
  }
}

function navigateToPreviousField() {
  const currentInput = document.activeElement;
  if (currentInput && currentInput.tagName === 'INPUT') {
    const inputs = Array.from(allInputs);
    const currentIndex = inputs.indexOf(currentInput);
    if (currentIndex > 0) {
      inputs[currentIndex - 1].focus();
      const label = inputs[currentIndex - 1].getAttribute('data-voice-label') || inputs[currentIndex - 1].id;
      speak(`Moved to ${label} field.`);
    } else {
      speak('You are on the first field.');
    }
  }
}

function speak(text) {
  if (!speechSynthesis) return;
  
  // Cancel any ongoing speech
  speechSynthesis.cancel();
  
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;
  
  speechSynthesis.speak(utterance);
}

// Enhanced focus events with voice feedback
function enhanceFocusWithVoice() {
  allInputs.forEach(input => {
    input.addEventListener('focus', () => {
      if (isListening) {
        const label = input.getAttribute('data-voice-label') || input.id;
        const hint = input.getAttribute('aria-describedby') 
          ? document.getElementById(input.getAttribute('aria-describedby').split(' ')[0])?.textContent 
          : '';
        
        let message = `${label} field.`;
        if (hint) message += ` ${hint}.`;
        
        // Only speak if voice is active and not currently filling
        if (!currentVoiceField) {
          speak(message);
        }
      }
    });
  });
}

// Map and Location Functions
function initMap() {
  const mapContainer = document.getElementById('map');
  if (!mapContainer) return;
  
  // Initialize map with default center (world view)
  map = L.map('map', {
    zoomControl: true,
    keyboard: true,
    scrollWheelZoom: true
  }).setView([20, 0], 2);
  
  // Add OpenStreetMap tile layer
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
  
  // Make map keyboard accessible
  mapContainer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      map.panBy([0, -50]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      map.panBy([0, 50]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      map.panBy([-50, 0]);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      map.panBy([50, 0]);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      map.zoomIn();
    } else if (e.key === '-') {
      e.preventDefault();
      map.zoomOut();
    }
  });
}

function getCurrentLocation() {
  const locationBtn = document.getElementById('getLocation');
  const locationStatus = document.getElementById('locationStatus');
  const mapContainer = document.getElementById('map');
  
  if (!navigator.geolocation) {
    updateLocationStatus('error', 'Geolocation is not supported by your browser.');
    if (isListening) speak('Geolocation is not supported by your browser.');
    return;
  }
  
  // Disable button and show loading
  if (locationBtn) locationBtn.disabled = true;
  updateLocationStatus('loading', 'Getting your location...');
  if (mapContainer) mapContainer.classList.add('loading');
  
  if (isListening) speak('Getting your location. Please wait.');
  
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      userLocation = { lat, lng };
      
      // Update map
      if (map) {
        map.setView([lat, lng], 13);
        
        // Remove existing marker if any
        if (userMarker) {
          map.removeLayer(userMarker);
        }
        
        // Add marker
        userMarker = L.marker([lat, lng])
          .addTo(map)
          .bindPopup('Your Current Location')
          .openPopup();
      }
      
      // Update form fields
      const latitudeInput = document.getElementById('latitude');
      const longitudeInput = document.getElementById('longitude');
      
      if (latitudeInput) latitudeInput.value = lat.toFixed(6);
      if (longitudeInput) longitudeInput.value = lng.toFixed(6);
      
      // Trigger input events for validation
      if (latitudeInput) latitudeInput.dispatchEvent(new Event('input', { bubbles: true }));
      if (longitudeInput) longitudeInput.dispatchEvent(new Event('input', { bubbles: true }));
      
      // Get address using reverse geocoding
      getAddressFromCoordinates(lat, lng);
      
      // Update status
      updateLocationStatus('success', 'Location found successfully!');
      if (mapContainer) mapContainer.classList.remove('loading');
      if (locationBtn) locationBtn.disabled = false;
      
      // Update section progress
      updateSectionProgress('4');
      updateFormProgress();
      
      if (isListening) {
        speak(`Location found. Latitude ${lat.toFixed(4)}, Longitude ${lng.toFixed(4)}.`);
      }
    },
    (error) => {
      let errorMessage = 'Unable to retrieve your location.';
      
      switch(error.code) {
        case error.PERMISSION_DENIED:
          errorMessage = 'Location access denied by user.';
          break;
        case error.POSITION_UNAVAILABLE:
          errorMessage = 'Location information unavailable.';
          break;
        case error.TIMEOUT:
          errorMessage = 'Location request timed out.';
          break;
      }
      
      updateLocationStatus('error', errorMessage);
      if (mapContainer) mapContainer.classList.remove('loading');
      if (locationBtn) locationBtn.disabled = false;
      
      if (isListening) speak(errorMessage);
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    }
  );
}

function getAddressFromCoordinates(lat, lng) {
  // Use Nominatim (OpenStreetMap's geocoding service)
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
  
  fetch(url)
    .then(response => response.json())
    .then(data => {
      const addressInput = document.getElementById('address');
      if (addressInput && data.display_name) {
        addressInput.value = data.display_name;
        addressInput.dispatchEvent(new Event('input', { bubbles: true }));
        updateSectionProgress('4');
        updateFormProgress();
        
        if (isListening) {
          speak(`Address found: ${data.display_name}`);
        }
      }
    })
    .catch(error => {
      console.error('Geocoding error:', error);
      const addressInput = document.getElementById('address');
      if (addressInput) {
        addressInput.value = 'Address lookup failed';
      }
    });
}

function updateLocationStatus(type, message) {
  const locationStatus = document.getElementById('locationStatus');
  if (!locationStatus) return;
  
  locationStatus.className = `location-status ${type}`;
  locationStatus.textContent = message;
}

function initLocationSection() {
  const locationBtn = document.getElementById('getLocation');
  const mapContainer = document.getElementById('map');
  
  if (locationBtn) {
    locationBtn.addEventListener('click', () => {
      getCurrentLocation();
    });
    
    locationBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        locationBtn.click();
      }
    });
  }
  
  // Initialize map after a short delay to ensure Leaflet is loaded
  setTimeout(() => {
    if (mapContainer && typeof L !== 'undefined') {
      initMap();
    } else if (mapContainer) {
      // Wait for Leaflet to load
      const checkLeaflet = setInterval(() => {
        if (typeof L !== 'undefined') {
          clearInterval(checkLeaflet);
          initMap();
        }
      }, 100);
      
      // Timeout after 5 seconds
      setTimeout(() => {
        clearInterval(checkLeaflet);
        if (!map) {
          updateLocationStatus('error', 'Map library failed to load. Please refresh the page.');
        }
      }, 5000);
    }
  }, 100);
}

// GUI Menu System
function initGUIMenus() {
  const menuItems = document.querySelectorAll('.menu-item[id^="menu"]');
  const dropdowns = document.querySelectorAll('.dropdown-menu');
  
  // Menu item click handlers
  menuItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const menuId = item.id.replace('menu', '').toLowerCase() + 'Menu';
      const dropdown = document.getElementById(menuId);
      
      // Close all other dropdowns
      dropdowns.forEach(d => {
        if (d !== dropdown) {
          d.classList.remove('show');
        }
      });
      
      // Toggle current dropdown
      if (dropdown) {
        dropdown.classList.toggle('show');
        item.classList.toggle('active');
        
        // Position dropdown relative to menu item
        const rect = item.getBoundingClientRect();
        dropdown.style.left = rect.left + 'px';
        dropdown.style.top = rect.bottom + 'px';
      }
    });
    
    // Keyboard support
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        item.click();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const menuId = item.id.replace('menu', '').toLowerCase() + 'Menu';
        const dropdown = document.getElementById(menuId);
        if (dropdown) {
          dropdown.classList.add('show');
          const firstItem = dropdown.querySelector('.dropdown-item');
          if (firstItem) firstItem.focus();
        }
      }
    });
  });
  
  // Close dropdowns when clicking outside
  document.addEventListener('click', () => {
    dropdowns.forEach(d => d.classList.remove('show'));
    menuItems.forEach(m => m.classList.remove('active'));
  });
  
  // Prevent dropdown from closing when clicking inside
  dropdowns.forEach(dropdown => {
    dropdown.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  });
  
  // Menu item actions
  document.getElementById('menuPrint')?.addEventListener('click', () => {
    window.print();
  });
  
  document.getElementById('menuClear')?.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all fields?')) {
      form.reset();
      updateFormProgress();
    }
  });
  
  document.getElementById('toggleMouse')?.addEventListener('click', () => {
    mouseToggle.click();
  });
  
  document.getElementById('toggleVoice')?.addEventListener('click', () => {
    const voiceToggle = document.getElementById('voiceToggle');
    if (voiceToggle) voiceToggle.click();
  });
  
  document.getElementById('menuHelpGuide')?.addEventListener('click', () => {
    alert('User Guide:\n\n1. Fill in all required fields\n2. Use Tab to navigate\n3. Enable voice control for hands-free operation\n4. Click Get Location to auto-fill location data\n5. Submit when all fields are complete');
  });
  
  document.getElementById('menuKeyboard')?.addEventListener('click', () => {
    alert('Keyboard Shortcuts:\n\nCtrl+V - Toggle Voice\nCtrl+Z - Undo\nCtrl+Y - Redo\nCtrl+S - Save\nEsc - Reset\nTab - Navigate fields\nEnter - Submit');
  });
  
  document.getElementById('menuAbout')?.addEventListener('click', () => {
    alert('Enhanced Contact & Registration Form\n\nVersion 1.0\nBuilt with GUI principles\nSupports: Keyboard, Mouse, Voice, and Location features');
  });
}

// Toolbar functionality
function initToolbar() {
  document.getElementById('toolNew')?.addEventListener('click', () => {
    if (confirm('Create a new form? All current data will be lost.')) {
      form.reset();
      updateFormProgress();
    }
  });
  
  document.getElementById('toolSave')?.addEventListener('click', () => {
    // Save form data to localStorage
    const formData = {};
    form.querySelectorAll('input').forEach(input => {
      if (input.value) {
        formData[input.id] = input.value;
      }
    });
    localStorage.setItem('formData', JSON.stringify(formData));
    alert('Form data saved locally!');
  });
  
  document.getElementById('toolVoice')?.addEventListener('click', () => {
    const voiceToggle = document.getElementById('voiceToggle');
    if (voiceToggle) voiceToggle.click();
  });
  
  document.getElementById('toolLocation')?.addEventListener('click', () => {
    const locationBtn = document.getElementById('getLocation');
    if (locationBtn) locationBtn.click();
  });
  
  // Quick actions
  document.getElementById('quickSave')?.addEventListener('click', () => {
    document.getElementById('toolSave')?.click();
  });
  
  document.getElementById('quickReset')?.addEventListener('click', () => {
    form.reset();
    updateFormProgress();
  });
}

// Window controls
function initWindowControls() {
  document.querySelector('.window-btn.minimize')?.addEventListener('click', () => {
    const container = document.querySelector('.container');
    if (container) {
      container.style.transform = 'scale(0.95)';
      container.style.opacity = '0.7';
      setTimeout(() => {
        container.style.transform = '';
        container.style.opacity = '';
      }, 200);
    }
  });
  
  document.querySelector('.window-btn.maximize')?.addEventListener('click', () => {
    const container = document.querySelector('.container');
    if (container) {
      if (container.style.maxWidth === '100%') {
        container.style.maxWidth = '';
        container.style.margin = '';
      } else {
        container.style.maxWidth = '100%';
        container.style.margin = '0';
        container.style.borderRadius = '0';
      }
    }
  });
  
  document.querySelector('.window-btn.close')?.addEventListener('click', () => {
    if (confirm('Are you sure you want to close? Unsaved changes will be lost.')) {
      window.close();
    }
  });
}

// Keyboard shortcuts
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd combinations
    if (e.ctrlKey || e.metaKey) {
      switch(e.key.toLowerCase()) {
        case 's':
          e.preventDefault();
          document.getElementById('toolSave')?.click();
          break;
        case 'n':
          e.preventDefault();
          document.getElementById('toolNew')?.click();
          break;
        case 'p':
          e.preventDefault();
          window.print();
          break;
        case 'i':
          e.preventDefault();
          alert('Import feature coming soon!');
          break;
        case 'e':
          e.preventDefault();
          alert('Export feature coming soon!');
          break;
        case '=':
        case '+':
          e.preventDefault();
          document.body.style.zoom = (parseFloat(document.body.style.zoom) || 1) + 0.1;
          break;
        case '-':
          e.preventDefault();
          document.body.style.zoom = Math.max(0.5, (parseFloat(document.body.style.zoom) || 1) - 0.1);
          break;
      }
    }
    
    // F1 for help
    if (e.key === 'F1') {
      e.preventDefault();
      document.getElementById('menuHelpGuide')?.click();
    }
  });
}

// Menu-Based Navigation
function initMenuBasedNavigation() {
  const navButtons = document.querySelectorAll('.nav-menu-btn');
  const sectionNames = {
    '1': 'Farmer Information',
    '2': 'Farm Location & Size',
    '3': 'Farm Type & Land Ownership',
    '4': 'Crops Grown',
    '5': 'Livestock & Cattle',
    '6': 'Irrigation Methods',
    '7': 'Fertilizer & Pesticide',
    '8': 'Crop Yield & Production',
    '9': 'Challenges & Issues',
    '10': 'Guidance & Awareness',
    '11': 'Submit Information'
  };
  
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const sectionNum = btn.dataset.section;
      const section = form.querySelector(`[data-section="${sectionNum}"]`);
      
      if (section) {
        const firstInput = section.querySelector('input');
        if (firstInput) {
          firstInput.focus();
          activateSection(sectionNum);
          updateBreadcrumb(sectionNames[sectionNum]);
          
          // Update nav button states
          navButtons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
        }
      }
    });
    
    // Keyboard support
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        btn.click();
      }
    });
  });
  
  // Update nav buttons based on section completion
  form.addEventListener('input', () => {
    updateNavButtonStates();
  });
  form.addEventListener('change', () => {
    updateNavButtonStates();
  });
}

function updateNavButtonStates() {
  const navButtons = document.querySelectorAll('.nav-menu-btn');
  
  navButtons.forEach(btn => {
    const sectionNum = btn.dataset.section;
    const section = form.querySelector(`[data-section="${sectionNum}"]`);
    
    if (section) {
      const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
      const completed = Array.from(sectionFields).filter(field => {
        if (field.readOnly) {
          return field.value && field.value.trim() !== '';
        }
        if (field.tagName === 'SELECT') {
          return field.value && field.value.trim() !== '';
        }
        return field.validity.valid && field.value;
      }).length;
      
      if (completed === sectionFields.length && completed > 0) {
        btn.classList.add('completed');
      } else {
        btn.classList.remove('completed');
      }
    }
  });
}

function updateBreadcrumb(sectionName) {
  const breadcrumb = document.getElementById('currentBreadcrumb');
  if (breadcrumb) {
    breadcrumb.textContent = sectionName;
  }
}

// Context Menu
function initContextMenu() {
  const contextMenu = document.createElement('div');
  contextMenu.className = 'context-menu';
  contextMenu.id = 'contextMenu';
  contextMenu.innerHTML = `
    <button class="context-menu-item" data-action="cut">
      <span class="menu-icon">✂️</span>
      <span>Cut</span>
      <span class="shortcut">Ctrl+X</span>
    </button>
    <button class="context-menu-item" data-action="copy">
      <span class="menu-icon">📋</span>
      <span>Copy</span>
      <span class="shortcut">Ctrl+C</span>
    </button>
    <button class="context-menu-item" data-action="paste">
      <span class="menu-icon">📄</span>
      <span>Paste</span>
      <span class="shortcut">Ctrl+V</span>
    </button>
    <div class="dropdown-divider"></div>
    <button class="context-menu-item" data-action="selectAll">
      <span class="menu-icon">☑️</span>
      <span>Select All</span>
      <span class="shortcut">Ctrl+A</span>
    </button>
  `;
  document.body.appendChild(contextMenu);
  
  // Show context menu on right-click
  document.addEventListener('contextmenu', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
      e.preventDefault();
      showContextMenu(e.pageX, e.pageY, e.target);
    }
  });
  
  // Hide context menu on click
  document.addEventListener('click', () => {
    contextMenu.classList.remove('show');
  });
  
  // Context menu actions
  contextMenu.querySelectorAll('.context-menu-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = item.dataset.action;
      const activeElement = document.activeElement;
      
      if (activeElement && (activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA')) {
        switch(action) {
          case 'cut':
            document.execCommand('cut');
            break;
          case 'copy':
            document.execCommand('copy');
            break;
          case 'paste':
            document.execCommand('paste');
            break;
          case 'selectAll':
            activeElement.select();
            break;
        }
      }
      contextMenu.classList.remove('show');
    });
  });
}

function showContextMenu(x, y, target) {
  const contextMenu = document.getElementById('contextMenu');
  if (contextMenu) {
    contextMenu.style.left = x + 'px';
    contextMenu.style.top = y + 'px';
    contextMenu.classList.add('show');
  }
}

// Field Menu Dropdowns
function initFieldMenus() {
  // Full name menu
  const fullnameMenuBtn = document.getElementById('fullnameMenuBtn');
  const fullnameMenu = document.getElementById('fullnameMenu');
  const fullnameInput = document.getElementById('fullname');
  
  if (fullnameMenuBtn && fullnameMenu) {
    fullnameMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fullnameMenu.classList.toggle('show');
      fullnameMenuBtn.classList.toggle('active');
    });
    
    fullnameMenu.querySelectorAll('.field-menu-item').forEach(item => {
      item.addEventListener('click', () => {
        if (item.dataset.value === 'custom') {
          fullnameInput.focus();
        } else {
          fullnameInput.value = item.dataset.value;
          fullnameInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        fullnameMenu.classList.remove('show');
        fullnameMenuBtn.classList.remove('active');
      });
    });
  }
  
  // Email menu
  const emailMenuBtn = document.getElementById('emailMenuBtn');
  const emailMenu = document.getElementById('emailMenu');
  const emailInput = document.getElementById('email');
  
  if (emailMenuBtn && emailMenu) {
    emailMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      emailMenu.classList.toggle('show');
      emailMenuBtn.classList.toggle('active');
    });
    
    emailMenu.querySelectorAll('.field-menu-item').forEach(item => {
      item.addEventListener('click', () => {
        const currentValue = emailInput.value.split('@')[0] || '';
        emailInput.value = currentValue + item.dataset.suffix;
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
        emailMenu.classList.remove('show');
        emailMenuBtn.classList.remove('active');
      });
    });
  }
  
  // Close menus when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu-input-wrapper') && !e.target.closest('.field-menu')) {
      document.querySelectorAll('.field-menu').forEach(menu => {
        menu.classList.remove('show');
      });
      document.querySelectorAll('.menu-select-btn').forEach(btn => {
        btn.classList.remove('active');
      });
    }
  });
  
  // Close menus on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.field-menu').forEach(menu => {
        menu.classList.remove('show');
      });
      document.querySelectorAll('.menu-select-btn').forEach(btn => {
        btn.classList.remove('active');
      });
    }
  });
}

// Wizard Mode
let currentWizardStep = 1;
const totalWizardSteps = 10;

function initWizardMode() {
  const wizardToggle = document.getElementById('wizardModeToggle');
  const wizardNav = document.getElementById('wizardNav');
  const wizardPrev = document.getElementById('wizardPrev');
  const wizardNext = document.getElementById('wizardNext');
  
  if (!wizardToggle || !wizardNav) return;
  
  wizardToggle.addEventListener('change', (e) => {
    if (e.target.checked) {
      form.classList.add('wizard-mode');
      wizardNav.style.display = 'flex';
      showWizardStep(1);
      if (isListening) speak('Wizard mode enabled. Step-by-step guidance activated.');
    } else {
      form.classList.remove('wizard-mode');
      wizardNav.style.display = 'none';
      sections.forEach(s => s.classList.remove('active-wizard'));
      if (isListening) speak('Wizard mode disabled.');
    }
  });
  
  wizardPrev?.addEventListener('click', () => {
    if (currentWizardStep > 1) {
      showWizardStep(currentWizardStep - 1);
    }
  });
  
  wizardNext?.addEventListener('click', () => {
    if (currentWizardStep < totalWizardSteps) {
      // Validate current step before proceeding
      const currentSection = form.querySelector(`[data-section="${currentWizardStep}"]`);
      if (currentSection) {
        const sectionFields = currentSection.querySelectorAll('input[data-section], select[data-section]');
        const allValid = Array.from(sectionFields).every(field => {
          if (field.readOnly) {
            return field.value && field.value.trim() !== '';
          }
          if (field.tagName === 'SELECT') {
            return field.value && field.value.trim() !== '';
          }
          return field.validity.valid && field.value;
        });
        
        if (allValid) {
          showWizardStep(currentWizardStep + 1);
        } else {
          alert('Please complete all fields in this section before proceeding.');
          const firstInvalid = currentSection.querySelector('input:invalid, select[required]:not([value]):not([value=""])');
          if (!firstInvalid) {
            // Check for empty required selects
            const emptySelect = Array.from(currentSection.querySelectorAll('select[required]')).find(sel => !sel.value);
            if (emptySelect) {
              emptySelect.focus();
            } else {
              const firstField = currentSection.querySelector('input, select');
              if (firstField) firstField.focus();
            }
          } else {
            firstInvalid.focus();
          }
        }
      }
    } else {
      // Last step - submit form
      form.dispatchEvent(new Event('submit'));
    }
  });
}

function showWizardStep(step) {
  currentWizardStep = step;
  
  // Hide all sections
  sections.forEach(s => {
    s.classList.remove('active-wizard');
  });
  
  // Show current section
  const currentSection = form.querySelector(`[data-section="${step}"]`);
  if (currentSection) {
    currentSection.classList.add('active-wizard');
    activateSection(step.toString());
    
    // Focus first input
    const firstInput = currentSection.querySelector('input');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 100);
    }
  }
  
  // Update wizard UI
  updateWizardUI();
  
  if (isListening) {
    const sectionNames = {
      '1': 'Farmer Information',
      '2': 'Farm Location & Size',
      '3': 'Farm Type & Land Ownership',
      '4': 'Crops Grown',
      '5': 'Livestock & Cattle',
      '6': 'Irrigation Methods',
      '7': 'Fertilizer & Pesticide',
      '8': 'Crop Yield & Production',
      '9': 'Challenges & Issues',
      '10': 'Guidance & Awareness',
      '11': 'Submit Information'
    };
    speak(`Step ${step} of ${totalWizardSteps}: ${sectionNames[step]}`);
  }
}

function updateWizardUI() {
  const currentStepEl = document.getElementById('currentStep');
  if (currentStepEl) {
    currentStepEl.textContent = currentWizardStep;
  }
  
  // Update step indicators
  document.querySelectorAll('.wizard-step').forEach((stepEl, index) => {
    const stepNum = index + 1;
    stepEl.classList.remove('active');
    
    if (stepNum === currentWizardStep) {
      stepEl.classList.add('active');
    }
    
    // Check if step is completed
    const section = form.querySelector(`[data-section="${stepNum}"]`);
    if (section) {
      const sectionFields = section.querySelectorAll('input[data-section], select[data-section]');
      const allValid = Array.from(sectionFields).every(field => {
        if (field.readOnly) {
          return field.value && field.value.trim() !== '';
        }
        if (field.tagName === 'SELECT') {
          return field.value && field.value.trim() !== '';
        }
        return field.validity.valid && field.value;
      });
      
      if (allValid && sectionFields.length > 0) {
        stepEl.setAttribute('data-complete', 'true');
      } else {
        stepEl.setAttribute('data-complete', 'false');
      }
    }
  });
  
  // Update buttons
  const wizardPrev = document.getElementById('wizardPrev');
  const wizardNext = document.getElementById('wizardNext');
  
  if (wizardPrev) {
    wizardPrev.disabled = currentWizardStep === 1;
  }
  
  if (wizardNext) {
    if (currentWizardStep === totalWizardSteps) {
      wizardNext.textContent = 'Submit';
    } else {
      wizardNext.innerHTML = '<span>Next →</span>';
    }
  }
}

// Direct Manipulation Interface (DMI)
function initDirectManipulation() {
  const dragDropToggle = document.getElementById('dragDropToggle');
  const resizeToggle = document.getElementById('resizeToggle');
  
  // Drag and Drop Toggle
  if (dragDropToggle) {
    dragDropToggle.addEventListener('change', (e) => {
      const sections = document.querySelectorAll('.draggable-section');
      sections.forEach(section => {
        section.draggable = e.target.checked;
        if (e.target.checked) {
          section.classList.add('draggable-enabled');
          showDMIFeedback('Drag & Drop Enabled - Drag sections to reorder');
        } else {
          section.classList.remove('draggable-enabled');
        }
      });
    });
  }
  
  // Resize Toggle
  if (resizeToggle) {
    resizeToggle.addEventListener('change', (e) => {
      const sections = document.querySelectorAll('.resizable-section');
      sections.forEach(section => {
        if (e.target.checked) {
          section.classList.add('resizable');
          showDMIFeedback('Resize Enabled - Drag resize handles to adjust size');
        } else {
          section.classList.remove('resizable');
        }
      });
    });
  }
  
  // Initialize Drag and Drop
  initDragAndDrop();
  
  // Initialize Resizing
  initResizing();
}

// Drag and Drop Functionality
function initDragAndDrop() {
  let draggedElement = null;
  let dragOverElement = null;
  
  document.addEventListener('dragstart', (e) => {
    if (e.target.classList.contains('draggable-section') && e.target.draggable) {
      draggedElement = e.target;
      e.target.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/html', e.target.outerHTML);
    }
  });
  
  document.addEventListener('dragend', (e) => {
    if (e.target.classList.contains('draggable-section')) {
      e.target.classList.remove('dragging');
      if (dragOverElement) {
        dragOverElement.classList.remove('drag-over');
      }
      draggedElement = null;
      dragOverElement = null;
    }
  });
  
  document.addEventListener('dragover', (e) => {
    if (e.target.classList.contains('draggable-section') && e.target.draggable) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      
      if (dragOverElement && dragOverElement !== e.target) {
        dragOverElement.classList.remove('drag-over');
      }
      
      if (e.target !== draggedElement) {
        e.target.classList.add('drag-over');
        dragOverElement = e.target;
      }
    }
  });
  
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    
    if (e.target.classList.contains('draggable-section') && draggedElement && e.target !== draggedElement) {
      const allSections = Array.from(form.querySelectorAll('.draggable-section'));
      const draggedIndex = allSections.indexOf(draggedElement);
      const targetIndex = allSections.indexOf(e.target);
      
      if (draggedIndex < targetIndex) {
        e.target.after(draggedElement);
      } else {
        e.target.before(draggedElement);
      }
      
      e.target.classList.remove('drag-over');
      showDMIFeedback('Section reordered successfully!');
      
      // Update section numbers if needed
      updateSectionOrder();
    }
  });
}

// Resizing Functionality
function initResizing() {
  let resizing = false;
  let currentSection = null;
  let startX = 0;
  let startWidth = 0;
  
  document.addEventListener('mousedown', (e) => {
    if (e.target.closest('.resize-handle') && e.target.closest('.resizable-section').classList.contains('resizable')) {
      resizing = true;
      currentSection = e.target.closest('.resizable-section');
      startX = e.pageX;
      startWidth = currentSection.offsetWidth;
      currentSection.classList.add('resizing');
      document.body.style.cursor = 'col-resize';
      e.preventDefault();
    }
  });
  
  document.addEventListener('mousemove', (e) => {
    if (resizing && currentSection) {
      const width = startWidth + (e.pageX - startX);
      const minWidth = 300;
      const maxWidth = window.innerWidth - 100;
      const newWidth = Math.max(minWidth, Math.min(maxWidth, width));
      currentSection.style.width = newWidth + 'px';
      showDMIFeedback(`Width: ${Math.round(newWidth)}px`);
    }
  });
  
  document.addEventListener('mouseup', () => {
    if (resizing && currentSection) {
      resizing = false;
      currentSection.classList.remove('resizing');
      document.body.style.cursor = '';
      currentSection = null;
      hideDMIFeedback();
    }
  });
}

function updateSectionOrder() {
  const sections = form.querySelectorAll('.draggable-section');
  sections.forEach((section, index) => {
    // Update visual order if needed
    section.style.order = index;
  });
}

function showDMIFeedback(message) {
  let feedback = document.getElementById('dmiFeedback');
  if (!feedback) {
    feedback = document.createElement('div');
    feedback.id = 'dmiFeedback';
    feedback.className = 'dmi-feedback';
    document.body.appendChild(feedback);
  }
  feedback.textContent = message;
  feedback.classList.add('show');
  
  setTimeout(() => {
    feedback.classList.remove('show');
  }, 2000);
}

function hideDMIFeedback() {
  const feedback = document.getElementById('dmiFeedback');
  if (feedback) {
    feedback.classList.remove('show');
  }
}

// Gesture Recognition
function initGestureRecognition() {
  const gestureToggle = document.getElementById('gestureToggle');
  
  if (!gestureToggle) return;
  
  let gestureEnabled = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchEndX = 0;
  let touchEndY = 0;
  let lastTouchTime = 0;
  let touchCount = 0;
  
  gestureToggle.addEventListener('change', (e) => {
    gestureEnabled = e.target.checked;
    if (gestureEnabled) {
      showDMIFeedback('Gesture Controls Enabled - Swipe, pinch, and tap gestures active');
      document.body.classList.add('gesture-enabled');
      showGestureQuickGuide();
      if (isListening) speak('Gesture controls enabled. Swipe right for next section, swipe left for previous section.');
    } else {
      document.body.classList.remove('gesture-enabled');
      hideGestureQuickGuide();
    }
  });
  
  // Touch Gestures
  document.addEventListener('touchstart', (e) => {
    if (!gestureEnabled) return;
    
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchCount = e.touches.length;
    lastTouchTime = Date.now();
    
    // Double tap detection
    const currentTime = Date.now();
    if (currentTime - lastTouchTime < 300) {
      handleDoubleTap(e);
    }
  }, { passive: true });
  
  document.addEventListener('touchend', (e) => {
    if (!gestureEnabled) return;
    
    touchEndX = e.changedTouches[0].clientX;
    touchEndY = e.changedTouches[0].clientY;
    
    handleSwipe();
  }, { passive: true });
  
  document.addEventListener('touchmove', (e) => {
    if (!gestureEnabled || e.touches.length !== 2) return;
    
    // Pinch zoom detection
    if (e.touches.length === 2) {
      handlePinchZoom(e);
    }
  }, { passive: true });
  
  // Mouse gestures (for desktop)
  let mouseDown = false;
  let mouseStartX = 0;
  let mouseStartY = 0;
  
  document.addEventListener('mousedown', (e) => {
    if (!gestureEnabled || e.button !== 0) return;
    mouseDown = true;
    mouseStartX = e.clientX;
    mouseStartY = e.clientY;
  });
  
  document.addEventListener('mouseup', (e) => {
    if (!gestureEnabled || !mouseDown) return;
    mouseDown = false;
    
    const deltaX = e.clientX - mouseStartX;
    const deltaY = e.clientY - mouseStartY;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    
    if (distance > 50) {
      handleMouseSwipe(deltaX, deltaY);
    }
  });
  
  // Keyboard shortcuts for gestures
  document.addEventListener('keydown', (e) => {
    if (!gestureEnabled) return;
    
    // Arrow keys for navigation
    if (e.key === 'ArrowLeft' && e.ctrlKey) {
      e.preventDefault();
      navigateToPreviousSection();
    } else if (e.key === 'ArrowRight' && e.ctrlKey) {
      e.preventDefault();
      navigateToNextSection();
    }
  });
}

function handleSwipe() {
  const deltaX = touchEndX - touchStartX;
  const deltaY = touchEndY - touchStartY;
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  const minSwipeDistance = 50;
  
  if (absX > minSwipeDistance || absY > minSwipeDistance) {
    if (absX > absY) {
      // Horizontal swipe
      if (deltaX > 0) {
        showGestureFeedback('→ Swipe Right', 'Navigate to next section');
        navigateToNextSection();
      } else {
        showGestureFeedback('← Swipe Left', 'Navigate to previous section');
        navigateToPreviousSection();
      }
    } else {
      // Vertical swipe
      if (deltaY > 0) {
        showGestureFeedback('↓ Swipe Down', 'Scroll down');
      } else {
        showGestureFeedback('↑ Swipe Up', 'Scroll up');
      }
    }
  }
}

function handleMouseSwipe(deltaX, deltaY) {
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  
  if (absX > absY) {
    if (deltaX > 0) {
      navigateToNextSection();
    } else {
      navigateToPreviousSection();
    }
  }
}

function handleDoubleTap(e) {
  const target = e.target;
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
    target.select();
    showGestureFeedback('👆 Double Tap', 'Text selected');
    if (isListening) speak('Text selected');
  } else {
    // Toggle section visibility
    const section = target.closest('.form-section');
    if (section) {
      const content = section.querySelector('.section-content');
      if (content) {
        const isHidden = content.style.display === 'none';
        content.style.display = isHidden ? 'block' : 'none';
        showGestureFeedback('👆 Double Tap', isHidden ? 'Section expanded' : 'Section collapsed');
        if (isListening) speak(isHidden ? 'Section expanded' : 'Section collapsed');
      }
    }
  }
}

function handlePinchZoom(e) {
  if (e.touches.length === 2) {
    const touch1 = e.touches[0];
    const touch2 = e.touches[1];
    const distance = Math.hypot(
      touch2.clientX - touch1.clientX,
      touch2.clientY - touch1.clientY
    );
    
    // Show pinch indicator
    const indicator = document.getElementById('pinchZoomIndicator');
    if (!indicator) {
      const newIndicator = document.createElement('div');
      newIndicator.id = 'pinchZoomIndicator';
      newIndicator.className = 'pinch-zoom-indicator';
      document.body.appendChild(newIndicator);
    }
    
    const zoomIndicator = document.getElementById('pinchZoomIndicator');
    const baseDistance = 200; // Approximate base distance
    const zoomLevel = Math.round((distance / baseDistance) * 100);
    zoomIndicator.textContent = `${zoomLevel}%`;
    zoomIndicator.classList.add('show');
    
    // Apply zoom to container
    const container = document.querySelector('.container');
    if (container) {
      container.style.transform = `scale(${distance / baseDistance})`;
      container.style.transformOrigin = 'center center';
    }
  }
}

function navigateToNextSection() {
  const currentSection = document.querySelector('.form-section.active');
  if (currentSection) {
    const currentNum = parseInt(currentSection.dataset.section);
    const nextNum = currentNum < 11 ? currentNum + 1 : 1;
    const nextSection = form.querySelector(`[data-section="${nextNum}"]`);
    if (nextSection) {
      const firstInput = nextSection.querySelector('input, select, textarea');
      if (firstInput) {
        firstInput.focus();
        activateSection(nextNum.toString());
      }
    }
  }
}

function navigateToPreviousSection() {
  const currentSection = document.querySelector('.form-section.active');
  if (currentSection) {
    const currentNum = parseInt(currentSection.dataset.section);
    const prevNum = currentNum > 1 ? currentNum - 1 : 11;
    const prevSection = form.querySelector(`[data-section="${prevNum}"]`);
    if (prevSection) {
      const firstInput = prevSection.querySelector('input, select, textarea');
      if (firstInput) {
        firstInput.focus();
        activateSection(prevNum.toString());
      }
    }
  }
}

function showGestureFeedback(gesture, action) {
  let indicator = document.getElementById('gestureIndicator');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.id = 'gestureIndicator';
    indicator.className = 'gesture-indicator';
    document.body.appendChild(indicator);
  }
  
  indicator.innerHTML = `
    <span class="gesture-icon">${gesture}</span>
    <span>${action}</span>
  `;
  indicator.classList.add('show');
  
  setTimeout(() => {
    indicator.classList.remove('show');
  }, 1500);
}

// Gesture Quick Guide
function showGestureQuickGuide() {
  let quickGuide = document.getElementById('gestureQuickGuide');
  if (!quickGuide) {
    quickGuide = document.createElement('div');
    quickGuide.id = 'gestureQuickGuide';
    quickGuide.className = 'gesture-quick-guide';
    quickGuide.innerHTML = `
      <div class="quick-guide-header">
        <strong>👆 Gestures Active!</strong>
        <button class="quick-guide-close" aria-label="Close quick guide">×</button>
      </div>
      <div class="quick-guide-content">
        <div class="quick-gesture-item">
          <span>👉 Swipe Right</span>
          <span>Next Section</span>
        </div>
        <div class="quick-gesture-item">
          <span>👈 Swipe Left</span>
          <span>Previous Section</span>
        </div>
        <div class="quick-gesture-item">
          <span>👆👆 Double Tap</span>
          <span>Select/Toggle</span>
        </div>
        <div class="quick-gesture-item">
          <span>🤏 Pinch</span>
          <span>Zoom</span>
        </div>
        <button class="quick-guide-help-btn" onclick="document.getElementById('gestureHelpBtn').click()">
          View Full Guide
        </button>
      </div>
    `;
    document.body.appendChild(quickGuide);
    
    // Close button
    quickGuide.querySelector('.quick-guide-close').addEventListener('click', () => {
      hideGestureQuickGuide();
    });
    
    // Auto-hide after 10 seconds
    setTimeout(() => {
      if (quickGuide) {
        quickGuide.style.opacity = '0.7';
      }
    }, 10000);
  }
  quickGuide.classList.add('show');
}

function hideGestureQuickGuide() {
  const quickGuide = document.getElementById('gestureQuickGuide');
  if (quickGuide) {
    quickGuide.classList.remove('show');
  }
}

// Gesture Help Modal
function initGestureHelp() {
  const helpBtn = document.getElementById('gestureHelpBtn');
  const helpModal = document.getElementById('gestureHelpModal');
  const closeBtn = document.getElementById('gestureHelpClose');
  
  if (!helpBtn || !helpModal || !closeBtn) return;
  
  helpBtn.addEventListener('click', () => {
    helpModal.classList.add('show');
    helpModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  });
  
  closeBtn.addEventListener('click', () => {
    helpModal.classList.remove('show');
    helpModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  });
  
  // Close on outside click
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) {
      helpModal.classList.remove('show');
      helpModal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
  });
  
  // Close on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && helpModal.classList.contains('show')) {
      helpModal.classList.remove('show');
      helpModal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
  });
}

// Initialize all enhancements
window.addEventListener('load', () => {
  initSectionEnhancements();
  initPasswordStrength();
  initPasswordToggle();
  initVoiceControl();
  initLocationSection();
  initGUIMenus();
  initToolbar();
  initWindowControls();
  initKeyboardShortcuts();
  initMenuBasedNavigation();
  initFieldMenus();
  initWizardMode();
  initContextMenu();
  initDirectManipulation();
  initGestureRecognition();
  initGestureHelp();
  enhanceFocusWithVoice();
  updateFormProgress();
  updateNavButtonStates();
  
  // Set initial section statuses
  sections.forEach(section => {
    const statusElement = section.querySelector('.section-status');
    if (statusElement) {
      statusElement.textContent = 'Pending';
      statusElement.className = 'section-status pending';
    }
  });
  
  // Focus first input
  const firstInput = form.querySelector('input, select');
  if (firstInput) {
    firstInput.focus();
    activateSection(firstInput.dataset.section);
    updateBreadcrumb('Farmer Information');
  }
  
  // Update nav button for first section
  const firstNavBtn = document.querySelector('.nav-menu-btn[data-section="1"]');
  if (firstNavBtn) {
    firstNavBtn.classList.add('active');
  }
  
  // Initialize agriculture-specific field menus
  initAgricultureFieldMenus();
  validateGuidanceCheckboxes();
});

// Initialize Agriculture Field Menus
function initAgricultureFieldMenus() {
  // District menu
  const districtMenuBtn = document.getElementById('districtMenuBtn');
  const districtMenu = document.getElementById('districtMenu');
  const districtInput = document.getElementById('farmDistrict');
  
  if (districtMenuBtn && districtMenu && districtInput) {
    const toggleDistrictMenu = (e) => {
      e.stopPropagation();
      districtMenu.classList.toggle('show');
      districtMenuBtn.classList.toggle('active');
      if (districtMenu.classList.contains('show')) {
        const firstItem = districtMenu.querySelector('.field-menu-item');
        if (firstItem) firstItem.focus();
      }
    };
    
    districtMenuBtn.addEventListener('click', toggleDistrictMenu);
    districtMenuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        toggleDistrictMenu(e);
      }
    });
    
    districtMenu.querySelectorAll('.field-menu-item').forEach(item => {
      const handleSelection = () => {
        if (item.dataset.value === 'custom') {
          districtInput.focus();
        } else {
          // Set the value
          districtInput.value = item.dataset.value;
          
          // Clear any existing errors immediately
          const errorElement = document.getElementById('farmDistrict-error');
          if (errorElement) {
            errorElement.textContent = '';
          }
          districtInput.setAttribute('aria-invalid', 'false');
          districtInput.classList.remove('error');
          
          // Trigger validation to confirm it's valid
          validateField(districtInput);
          
          // Update progress
          updateSectionProgress('2');
          updateFormProgress();
          
          // Ensure section error class is removed if district is now valid and no other errors exist
          const section = districtInput.closest('.form-section');
          if (section && districtInput.value && districtInput.value.trim() !== '') {
            // Check if there are any other fields with error messages
            const hasOtherErrors = Array.from(section.querySelectorAll('input[data-section], select[data-section]')).some(f => {
              if (f === districtInput) return false;
              const fError = document.getElementById(`${f.id}-error`);
              return fError && fError.textContent.trim() !== '';
            });
            
            // If no other errors, remove error class from section
            if (!hasOtherErrors) {
              section.classList.remove('error');
              const statusElement = section.querySelector('.section-status');
              if (statusElement) {
                // Only change status if it was showing error
                if (statusElement.textContent === 'Error') {
                  // Re-check section status properly
                  updateSectionStatus(section);
                }
              }
            }
          }
        }
        districtMenu.classList.remove('show');
        districtMenuBtn.classList.remove('active');
      };
      
      item.addEventListener('click', handleSelection);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelection();
        }
      });
    });
  }
  
  // Crops menu
  const cropsMenuBtn = document.getElementById('cropsMenuBtn');
  const cropsMenu = document.getElementById('cropsMenu');
  const cropsInput = document.getElementById('cropsGrown');
  
  if (cropsMenuBtn && cropsMenu && cropsInput) {
    const toggleCropsMenu = (e) => {
      e.stopPropagation();
      cropsMenu.classList.toggle('show');
      cropsMenuBtn.classList.toggle('active');
      if (cropsMenu.classList.contains('show')) {
        const firstItem = cropsMenu.querySelector('.field-menu-item');
        if (firstItem) firstItem.focus();
      }
    };
    
    cropsMenuBtn.addEventListener('click', toggleCropsMenu);
    cropsMenuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        toggleCropsMenu(e);
      }
    });
    
    cropsMenu.querySelectorAll('.field-menu-item').forEach(item => {
      const handleSelection = () => {
        if (item.dataset.value === 'custom') {
          cropsInput.focus();
        } else {
          const currentValue = cropsInput.value;
          cropsInput.value = currentValue ? `${currentValue}, ${item.dataset.value}` : item.dataset.value;
          
          // Clear any existing errors immediately
          const errorElement = document.getElementById('cropsGrown-error');
          if (errorElement) {
            errorElement.textContent = '';
          }
          cropsInput.setAttribute('aria-invalid', 'false');
          cropsInput.classList.remove('error');
          
          // Remove error class from section if this was the only error
          const section = cropsInput.closest('.form-section');
          if (section) {
            const hasOtherErrors = Array.from(section.querySelectorAll('input[data-section], select[data-section]')).some(f => {
              if (f === cropsInput) return false;
              const fError = document.getElementById(`${f.id}-error`);
              return fError && fError.textContent.trim() !== '';
            });
            if (!hasOtherErrors) {
              section.classList.remove('error');
            }
          }
          
          // Trigger validation to confirm it's valid
          cropsInput.dispatchEvent(new Event('input', { bubbles: true }));
          validateField(cropsInput);
          updateSectionProgress('4');
          updateFormProgress();
        }
        cropsMenu.classList.remove('show');
        cropsMenuBtn.classList.remove('active');
      };
      
      item.addEventListener('click', handleSelection);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelection();
        }
      });
    });
  }
  
  // Livestock menu
  const livestockMenuBtn = document.getElementById('livestockMenuBtn');
  const livestockMenu = document.getElementById('livestockMenu');
  const livestockInput = document.getElementById('livestockType');
  
  if (livestockMenuBtn && livestockMenu && livestockInput) {
    const toggleLivestockMenu = (e) => {
      e.stopPropagation();
      livestockMenu.classList.toggle('show');
      livestockMenuBtn.classList.toggle('active');
      if (livestockMenu.classList.contains('show')) {
        const firstItem = livestockMenu.querySelector('.field-menu-item');
        if (firstItem) firstItem.focus();
      }
    };
    
    livestockMenuBtn.addEventListener('click', toggleLivestockMenu);
    livestockMenuBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        toggleLivestockMenu(e);
      }
    });
    
    livestockMenu.querySelectorAll('.field-menu-item').forEach(item => {
      const handleSelection = () => {
        if (item.dataset.value === 'custom') {
          livestockInput.focus();
        } else {
          livestockInput.value = item.dataset.value;
          
          // Clear any existing errors immediately (livestock is optional, but clear if any)
          const errorElement = document.getElementById('livestockType-error');
          if (errorElement) {
            errorElement.textContent = '';
          }
          livestockInput.setAttribute('aria-invalid', 'false');
          livestockInput.classList.remove('error');
          
          // Remove error class from section if this was the only error
          const section = livestockInput.closest('.form-section');
          if (section) {
            const hasOtherErrors = Array.from(section.querySelectorAll('input[data-section], select[data-section]')).some(f => {
              if (f === livestockInput) return false;
              const fError = document.getElementById(`${f.id}-error`);
              return fError && fError.textContent.trim() !== '';
            });
            if (!hasOtherErrors) {
              section.classList.remove('error');
            }
          }
          
          // Trigger validation to confirm it's valid
          livestockInput.dispatchEvent(new Event('input', { bubbles: true }));
          validateField(livestockInput);
          updateSectionProgress('5');
          updateFormProgress();
        }
        livestockMenu.classList.remove('show');
        livestockMenuBtn.classList.remove('active');
      };
      
      item.addEventListener('click', handleSelection);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelection();
        }
      });
    });
  }
  
  // Guidance checkboxes validation
  const guidanceCheckboxes = document.querySelectorAll('input[name="guidance"]');
  const guidanceError = document.getElementById('guidanceNeeds-error');
  
  if (guidanceCheckboxes.length > 0) {
    guidanceCheckboxes.forEach(checkbox => {
      checkbox.addEventListener('change', () => {
        const checked = Array.from(guidanceCheckboxes).some(cb => cb.checked);
        if (checked && guidanceError) {
          guidanceError.textContent = '';
        }
      });
    });
  }
}

// Validate guidance checkboxes on form submit (separate from init function)
function validateGuidanceCheckboxes() {
  const guidanceCheckboxes = document.querySelectorAll('input[name="guidance"]');
  const guidanceError = document.getElementById('guidanceNeeds-error');
  
  if (guidanceCheckboxes.length > 0) {
    form.addEventListener('submit', function guidanceValidationHandler(e) {
      const checked = Array.from(guidanceCheckboxes).some(cb => cb.checked);
      if (!checked) {
        e.preventDefault();
        if (guidanceError) {
          guidanceError.textContent = 'Please select at least one area where you need guidance.';
        }
        const guidanceSection = document.getElementById('guidanceSection');
        if (guidanceSection) {
          activateSection('10');
          guidanceSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    });
  }
}