#!/usr/bin/env python3
"""
Setup script for PII Extension Python dependencies
Checks Python version and installs required packages
"""
import sys
import subprocess
import importlib.util


def check_python_version():
    """Check if Python version is 3.7 or higher"""
    version = sys.version_info
    if version.major < 3 or (version.major == 3 and version.minor < 7):
        print(f"Error: Python 3.7+ required. Found: {version.major}.{version.minor}.{version.micro}")
        return False
    print(f"✓ Python version: {version.major}.{version.minor}.{version.micro}")
    return True


def check_package_installed(package_name):
    """Check if a package is already installed"""
    spec = importlib.util.find_spec(package_name)
    return spec is not None


def install_requirements():
    """Install required packages from requirements.txt"""
    import os
    
    # Get the directory where this script is located
    script_dir = os.path.dirname(os.path.abspath(__file__))
    requirements_file = os.path.join(script_dir, "requirements.txt")
    
    if not os.path.exists(requirements_file):
        print(f"Error: requirements.txt not found at {requirements_file}")
        return False
    
    print(f"\nInstalling packages from {requirements_file}...")
    
    try:
        # Install requirements
        subprocess.check_call([
            sys.executable, "-m", "pip", "install", "-r", requirements_file
        ])
        print("✓ Packages installed successfully")
        
        # Download spaCy English model
        print("\nDownloading spaCy English language model...")
        subprocess.check_call([
            sys.executable, "-m", "spacy", "download", "en_core_web_lg"
        ])
        print("✓ spaCy model downloaded successfully")
        
        return True
    except subprocess.CalledProcessError as e:
        print(f"Error installing packages: {e}")
        return False


def verify_installation():
    """Verify that all required packages are installed"""
    required_packages = [
        ("presidio_analyzer", "Presidio Analyzer"),
        ("presidio_anonymizer", "Presidio Anonymizer"),
        ("spacy", "spaCy")
    ]
    
    print("\nVerifying installation...")
    all_installed = True
    
    for package, name in required_packages:
        if check_package_installed(package):
            print(f"✓ {name} installed")
        else:
            print(f"✗ {name} NOT installed")
            all_installed = False
    
    return all_installed


def main():
    """Main setup function"""
    print("=" * 60)
    print("PII Masking Extension - Python Environment Setup")
    print("=" * 60)
    
    # Check Python version
    if not check_python_version():
        sys.exit(1)
    
    # Check if already installed
    print("\nChecking for existing installations...")
    if check_package_installed("presidio_analyzer") and check_package_installed("presidio_anonymizer"):
        print("✓ Presidio is already installed!")
        
        # Ask if user wants to reinstall
        response = input("\nReinstall packages? (y/N): ").strip().lower()
        if response != 'y':
            print("\nSetup complete. Presidio is ready to use.")
            return
    
    # Install requirements
    if not install_requirements():
        print("\n✗ Setup failed. Please check the error messages above.")
        sys.exit(1)
    
    # Verify installation
    if verify_installation():
        print("\n" + "=" * 60)
        print("✓ Setup completed successfully!")
        print("=" * 60)
        print("\nYou can now use the PII Masking Extension.")
    else:
        print("\n✗ Installation verification failed.")
        sys.exit(1)


if __name__ == "__main__":
    main()
