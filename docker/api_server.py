#!/usr/bin/env python3
"""
Flask API server for Microsoft Presidio
Provides REST endpoints for PII detection and anonymization with custom pattern support
"""
from flask import Flask, request, jsonify
from flask_cors import CORS
from presidio_analyzer import AnalyzerEngine, PatternRecognizer, Pattern
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig
import json
import re
from typing import List, Dict, Any

app = Flask(__name__)
CORS(app)

# Initialize Presidio engines with custom recognizers
analyzer = AnalyzerEngine()
anonymizer = AnonymizerEngine()

# Register built-in pattern recognizers that might not be loaded by default
# This ensures SSN, Credit Card, etc. are always detected regardless of context

# US SSN recognizer (XXX-XX-XXXX or XXXXXXXXX formats)
ssn_patterns = [
    Pattern(name="SSN_DASHES", regex=r"\b\d{3}-\d{2}-\d{4}\b", score=0.85),
    Pattern(name="SSN_NODASHES", regex=r"\b\d{9}\b", score=0.5)  # Lower score for 9 digits alone
]
ssn_recognizer = PatternRecognizer(
    supported_entity="US_SSN",
    patterns=ssn_patterns,
    context=["ssn", "social security", "social", "security number"]
)
analyzer.registry.add_recognizer(ssn_recognizer)

# Credit card recognizer (various formats)
cc_patterns = [
    Pattern(name="CC_DASHES", regex=r"\b(?:4\d{3}|5[1-5]\d{2}|6011|3[47]\d{2})-?\d{4}-?\d{4}-?\d{4}\b", score=0.85),
    Pattern(name="CC_SPACES", regex=r"\b(?:4\d{3}|5[1-5]\d{2}|6011|3[47]\d{2})\s?\d{4}\s?\d{4}\s?\d{4}\b", score=0.85),
    Pattern(name="CC_NODASH", regex=r"\b(?:4\d{15}|5[1-5]\d{14}|6011\d{12}|3[47]\d{13})\b", score=0.7)
]
cc_recognizer = PatternRecognizer(
    supported_entity="CREDIT_CARD",
    patterns=cc_patterns,
    context=["credit card", "card number", "card no", "visa", "mastercard", "amex", "american express"]
)
analyzer.registry.add_recognizer(cc_recognizer)

# Phone number recognizer (US formats)
phone_patterns = [
    Pattern(name="PHONE_DASHES", regex=r"\b\d{3}-\d{3}-\d{4}\b", score=0.75),
    Pattern(name="PHONE_PARENS", regex=r"\(\d{3}\)\s*\d{3}-?\d{4}\b", score=0.85),
    Pattern(name="PHONE_DOTS", regex=r"\b\d{3}\.\d{3}\.\d{4}\b", score=0.75)
]
phone_recognizer = PatternRecognizer(
    supported_entity="PHONE_NUMBER",
    patterns=phone_patterns,
    context=["phone", "call", "tel", "telephone", "contact", "mobile", "cell"]
)
analyzer.registry.add_recognizer(phone_recognizer)

# IP Address recognizer (IPv4)
ip_patterns = [
    Pattern(name="IPV4", regex=r"\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\b", score=0.85)
]
ip_recognizer = PatternRecognizer(
    supported_entity="IP_ADDRESS",
    patterns=ip_patterns,
    context=["ip", "address", "ip address"]
)
analyzer.registry.add_recognizer(ip_recognizer)

# Store custom patterns
custom_patterns = {}


def load_custom_patterns():
    """Load custom patterns from JSON file"""
    global custom_patterns
    try:
        with open('custom_patterns.json', 'r') as f:
            custom_patterns = json.load(f)
    except FileNotFoundError:
        custom_patterns = {}


def create_pattern_recognizer(name: str, pattern: str, score: float = 0.85):
    """Create a Presidio PatternRecognizer from regex pattern"""
    try:
        patterns = [Pattern(name=name, regex=pattern, score=score)]
        recognizer = PatternRecognizer(
            supported_entity=name,
            patterns=patterns,
            context=[]
        )
        return recognizer
    except Exception as e:
        raise ValueError(f"Invalid pattern: {str(e)}")


@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({"status": "healthy", "service": "presidio-api"}), 200


@app.route('/detect', methods=['POST'])
def detect_pii():
    """
    Detect PII in text
    Request: {"text": str, "entities": list, "language": str, "custom_patterns": list}
    Response: {"success": bool, "detected_entities": list, "items_count": int}
    """
    try:
        data = request.get_json()
        text = data.get('text', '')
        entities = data.get('entities', [])
        language = data.get('language', 'en')
        custom_pattern_defs = data.get('custom_patterns', [])
        
        if not text:
            return jsonify({"error": "No text provided", "success": False}), 400
        
        # Create custom recognizers
        custom_recognizers = []
        for pattern_def in custom_pattern_defs:
            try:
                name = pattern_def.get('name')
                pattern = pattern_def.get('pattern')
                score = pattern_def.get('score', 0.85)
                
                if name and pattern:
                    recognizer = create_pattern_recognizer(name, pattern, score)
                    custom_recognizers.append(recognizer)
            except Exception as e:
                print(f"Warning: Failed to create recognizer: {e}")
        
        # Analyze with custom recognizers
        results = analyzer.analyze(
            text=text,
            entities=entities if entities else None,
            language=language,
            ad_hoc_recognizers=custom_recognizers if custom_recognizers else None
        )
        
        # Convert to JSON-serializable format
        detected = []
        for result in results:
            detected.append({
                "entity_type": result.entity_type,
                "start": result.start,
                "end": result.end,
                "score": result.score,
                "text": text[result.start:result.end]
            })
        
        return jsonify({
            "success": True,
            "detected_entities": detected,
            "items_count": len(detected)
        }), 200
        
    except Exception as e:
        return jsonify({"error": str(e), "success": False}), 500


@app.route('/anonymize', methods=['POST'])
def anonymize_pii():
    """
    Anonymize PII in text
    Request: {"text": str, "entities": list, "masking_pattern": str, "language": str, "custom_patterns": list}
    Response: {"success": bool, "anonymized_text": str, "detected_entities": list, "items_count": int}
    """
    try:
        data = request.get_json()
        text = data.get('text', '')
        entities = data.get('entities', [])
        masking_pattern = data.get('masking_pattern', 'replace')
        language = data.get('language', 'en')
        custom_pattern_defs = data.get('custom_patterns', [])
        
        # Debug logging
        print(f"=== ANONYMIZE REQUEST ===")
        print(f"Text length: {len(text)}")
        print(f"Entities received: {entities}")
        print(f"Masking pattern: {masking_pattern}")
        print(f"Custom patterns count: {len(custom_pattern_defs)}")
        
        if not text:
            return jsonify({"error": "No text provided", "success": False}), 400
        
        # Create custom recognizers
        custom_recognizers = []
        for pattern_def in custom_pattern_defs:
            try:
                name = pattern_def.get('name')
                pattern = pattern_def.get('pattern')
                score = pattern_def.get('score', 0.85)
                
                if name and pattern:
                    recognizer = create_pattern_recognizer(name, pattern, score)
                    custom_recognizers.append(recognizer)
            except Exception as e:
                print(f"Warning: Failed to create recognizer: {e}")
        
        # Analyze
        analyzer_results = analyzer.analyze(
            text=text,
            entities=entities if entities else None,
            language=language,
            ad_hoc_recognizers=custom_recognizers if custom_recognizers else None
        )
        
        # Define operators based on masking pattern
        operators = {}
        if masking_pattern == "replace":
            for entity_type in set([r.entity_type for r in analyzer_results]):
                operators[entity_type] = OperatorConfig("replace", {"new_value": f"<{entity_type}>"})
        elif masking_pattern == "redact":
            for entity_type in set([r.entity_type for r in analyzer_results]):
                operators[entity_type] = OperatorConfig("redact", {})
        elif masking_pattern == "hash":
            for entity_type in set([r.entity_type for r in analyzer_results]):
                operators[entity_type] = OperatorConfig("hash", {})
        
        # Anonymize
        anonymized_result = anonymizer.anonymize(
            text=text,
            analyzer_results=analyzer_results,
            operators=operators
        )
        
        # Prepare detected entities
        detected = []
        for result in analyzer_results:
            detected.append({
                "entity_type": result.entity_type,
                "start": result.start,
                "end": result.end,
                "score": result.score,
                "text": text[result.start:result.end]
            })
        
        # Debug result logging
        print(f"=== ANONYMIZE RESULT ===")
        print(f"Detected {len(detected)} entities: {[d['entity_type'] for d in detected]}")
        print(f"Anonymized text preview: {anonymized_result.text[:200] if len(anonymized_result.text) > 200 else anonymized_result.text}")
        
        return jsonify({
            "success": True,
            "anonymized_text": anonymized_result.text,
            "detected_entities": detected,
            "items_count": len(detected)
        }), 200
        
    except Exception as e:
        return jsonify({"error": str(e), "success": False}), 500


@app.route('/patterns', methods=['GET'])
def get_patterns():
    """Get all available custom patterns"""
    return jsonify({"patterns": custom_patterns}), 200


@app.route('/patterns', methods=['POST'])
def add_pattern():
    """
    Add a custom pattern
    Request: {"name": str, "pattern": str, "score": float}
    """
    try:
        data = request.get_json()
        name = data.get('name')
        pattern = data.get('pattern')
        score = data.get('score', 0.85)
        
        if not name or not pattern:
            return jsonify({"error": "Name and pattern required", "success": False}), 400
        
        # Validate pattern
        try:
            re.compile(pattern)
        except re.error as e:
            return jsonify({"error": f"Invalid regex pattern: {str(e)}", "success": False}), 400
        
        custom_patterns[name] = {"pattern": pattern, "score": score}
        
        return jsonify({"success": True, "message": f"Pattern '{name}' added"}), 200
        
    except Exception as e:
        return jsonify({"error": str(e), "success": False}), 500


if __name__ == '__main__':
    load_custom_patterns()
    print("Starting Presidio API server on port 5000...")
    app.run(host='0.0.0.0', port=5000, debug=False)
