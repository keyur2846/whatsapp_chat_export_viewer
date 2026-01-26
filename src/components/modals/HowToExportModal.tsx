import { useState } from 'react';
import androidStep1 from '../../assets/android_step1.png';
import androidStep2 from '../../assets/android_step2.png';
import androidStep3 from '../../assets/android_step3.png';
import iosStep1 from '../../assets/ios_step1.png';
import iosStep2 from '../../assets/ios_step2.png';
import iosStep3 from '../../assets/ios_step3.png';

interface HowToExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Platform icons
const AndroidIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M17.523 15.341c-.5 0-.908.406-.908.906s.406.907.908.907c.5 0 .907-.406.907-.907s-.407-.906-.907-.906zm-11.046 0c-.5 0-.907.406-.907.906s.406.907.907.907c.5 0 .908-.406.908-.907s-.407-.906-.908-.906zm11.408-5.594l1.936-3.352c.108-.187.046-.427-.139-.536-.187-.108-.425-.046-.535.139l-1.96 3.396c-1.48-.677-3.142-1.053-4.894-1.053s-3.415.376-4.895 1.053l-1.96-3.396c-.108-.187-.348-.248-.535-.139-.187.109-.248.349-.139.536l1.936 3.352C3.036 11.39 1 14.498 1 18.001h22c0-3.503-2.036-6.612-5.115-8.254zM6.293 17c-.5 0-.907-.406-.907-.907 0-.5.406-.906.907-.906.5 0 .908.406.908.906 0 .5-.407.907-.908.907zm11.414 0c-.5 0-.907-.406-.907-.907 0-.5.406-.906.907-.906.5 0 .908.406.908.906 0 .5-.407.907-.908.907z"/>
  </svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
  </svg>
);

// Arrow icon for flow
const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M12 5l7 7-7 7"/>
  </svg>
);

// Close icon
const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);

// Info icon
const InfoIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
  </svg>
);

export default function HowToExportModal({ isOpen, onClose }: HowToExportModalProps) {
  const [activeTab, setActiveTab] = useState<'android' | 'ios'>('android');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);

  if (!isOpen) return null;

  const steps = {
    android: [
      {
        title: 'Open Chat Menu',
        shortTitle: 'Menu',
        description: 'Open the chat you want to export and tap the three-dot menu icon in the top right corner of the screen.',
        image: androidStep1,
        tip: 'You can export individual or group chats'
      },
      {
        title: 'Select Export Option',
        shortTitle: 'Export',
        description: 'Tap "More" from the dropdown menu, then select "Export chat" from the expanded options.',
        image: androidStep2,
        tip: 'Look for the "Export chat" option near the bottom'
      },
      {
        title: 'Choose Media Setting',
        shortTitle: 'Save',
        description: 'Choose "Include Media" to export with photos/videos, or "Without Media" for just text messages.',
        image: androidStep3,
        tip: 'Including media creates a larger ZIP file'
      }
    ],
    ios: [
      {
        title: 'Open Contact Info',
        shortTitle: 'Info',
        description: 'Open the chat and tap the contact name or group name at the top of the screen to open chat info.',
        image: iosStep1,
        tip: 'Works for both individual and group chats'
      },
      {
        title: 'Find Export Option',
        shortTitle: 'Export',
        description: 'Scroll down in the contact/group info screen and tap "Export Chat" option.',
        image: iosStep2,
        tip: 'The option is usually near the bottom of the list'
      },
      {
        title: 'Choose Media Setting',
        shortTitle: 'Save',
        description: 'Select "Attach Media" to include photos/videos, or "Without Media" for text-only export.',
        image: iosStep3,
        tip: 'Save the ZIP file to Files app or share it'
      }
    ]
  };

  const currentSteps = steps[activeTab];

  return (
    <div className="wa-modal-overlay" onClick={onClose}>
      <div className="help-modal" onClick={(e) => e.stopPropagation()}>
        
        {/* Header with gradient accent */}
        <div className="help-modal__header">
          <div className="help-modal__header-content">
            <div className="help-modal__header-icon">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
              </svg>
            </div>
            <div>
              <h2 className="help-modal__title">How to Export Your Chat</h2>
              <p className="help-modal__subtitle">Follow these simple steps to export your WhatsApp conversation</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="help-modal__close-btn"
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Platform Tabs */}
        <div className="help-modal__tabs">
          <button
            onClick={() => { setActiveTab('android'); setSelectedStep(null); }}
            className={`help-modal__tab ${activeTab === 'android' ? 'help-modal__tab--active' : ''}`}
          >
            <AndroidIcon />
            <span>Android</span>
            {activeTab === 'android' && <div className="help-modal__tab-indicator" />}
          </button>
          <button
            onClick={() => { setActiveTab('ios'); setSelectedStep(null); }}
            className={`help-modal__tab ${activeTab === 'ios' ? 'help-modal__tab--active' : ''}`}
          >
            <AppleIcon />
            <span>iPhone</span>
            {activeTab === 'ios' && <div className="help-modal__tab-indicator" />}
          </button>
        </div>

        {/* Content */}
        <div className="help-modal__content">
          {/* Step Progress Bar */}
          <div className="help-modal__progress">
            {currentSteps.map((step, index) => (
              <div key={index} className="help-modal__progress-item">
                <button
                  onClick={() => setSelectedStep(selectedStep === index ? null : index)}
                  className={`help-modal__progress-step ${selectedStep === index ? 'help-modal__progress-step--active' : ''}`}
                >
                  <span className="help-modal__progress-number">{index + 1}</span>
                  <span className="help-modal__progress-label">{step.shortTitle}</span>
                </button>
                {index < currentSteps.length - 1 && (
                  <div className="help-modal__progress-arrow">
                    <ArrowIcon />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Steps Grid */}
          <div className="help-modal__steps">
            {currentSteps.map((step, index) => (
              <div 
                key={index} 
                className={`help-modal__step ${selectedStep === index ? 'help-modal__step--expanded' : ''}`}
                onClick={() => setSelectedStep(selectedStep === index ? null : index)}
              >
                {/* Step Card */}
                <div className="help-modal__step-card">
                  {/* Image Container with Phone Frame */}
                  <div className="help-modal__phone-frame">
                    <div className="help-modal__phone-notch"></div>
                    <div className="help-modal__step-image-wrapper">
                      <img 
                        src={step.image} 
                        alt={`Step ${index + 1}: ${step.title}`}
                        className="help-modal__step-image"
                        loading="lazy"
                      />
                      {/* Step Number Badge */}
                      <div className="help-modal__step-badge">
                        {index + 1}
                      </div>
                    </div>
                  </div>

                  {/* Step Info */}
                  <div className="help-modal__step-info">
                    <h3 className="help-modal__step-title">
                      <span className="help-modal__step-title-num">Step {index + 1}:</span>
                      {step.title}
                    </h3>
                    <p className="help-modal__step-desc">{step.description}</p>
                    
                    {/* Tip */}
                    <div className="help-modal__step-tip">
                      <InfoIcon />
                      <span>{step.tip}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Additional Info */}
          <div className="help-modal__info-box">
            <div className="help-modal__info-icon">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
              </svg>
            </div>
            <div className="help-modal__info-content">
              <strong>After exporting:</strong> Save the .zip file to your device, then upload it here. 
              We support both text-only (.txt) and media-included (.zip) exports.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="help-modal__footer">
          <button
            onClick={onClose}
            className="help-modal__secondary-btn"
          >
            Close
          </button>
          <button
            onClick={onClose}
            className="help-modal__done-btn"
          >
            Got it, let's upload!
          </button>
        </div>
      </div>
    </div>
  );
}
