#!/usr/bin/env python3
"""
PII Detector using Microsoft Presidio
Handles PII detection and anonymization via JSON input/output
"""
import sys
import json
from typing import List, Dict, Any

try:
    from presidio_analyzer import AnalyzerEngine, PatternRecognizer, Pattern
    from presidio_anonymizer import AnonymizerEngine
    from presidio_anonymizer.entities import OperatorConfig
except ImportError as e:
    print(json.dumps({
        "error": f"Presidio not installed: {str(e)}. Run 'PII Masking: Setup Python Environment' command.",
        "success": False
    }))
    sys.exit(1)


class PIIDetector:
    def __init__(self):
        """Initialize Presidio analyzer and anonymizer engines"""
        try:
            self.analyzer = AnalyzerEngine()
            self.anonymizer = AnonymizerEngine()
        except Exception as e:
            print(json.dumps({
                "error": f"Failed to initialize Presidio: {str(e)}",
                "success": False
            }))
            sys.exit(1)

    def create_pattern_recognizer(self, name: str, pattern: str, score: float = 0.85) -> PatternRecognizer:
        """Create a custom PatternRecognizer from regex pattern"""
        try:
            import re
            # Validate pattern
            re.compile(pattern)
            patterns = [Pattern(name=name, regex=pattern, score=score)]
            recognizer = PatternRecognizer(
                supported_entity=name,
                patterns=patterns,
                context=[]
            )
            return recognizer
        except Exception as e:
            raise ValueError(f"Invalid pattern '{name}': {str(e)}")

    def detect_pii(
        self, 
        text: str, 
        entities: List[str], 
        language: str = "en",
        custom_patterns: List[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        """
        Detect PII entities in text
        
        Args:
            text: Input text to analyze
            entities: List of entity types to detect
            language: Language code (default: en)
            custom_patterns: List of custom pattern definitions
        
        Returns:
            List of detected PII entities with metadata
        """
        try:
            # Create custom recognizers
            custom_recognizers = []
            if custom_patterns:
                for pattern_def in custom_patterns:
                    try:
                        name = pattern_def.get("name")
                        pattern = pattern_def.get("pattern")
                        score = pattern_def.get("score", 0.85)
                        
                        if name and pattern:
                            recognizer = self.create_pattern_recognizer(name, pattern, score)
                            custom_recognizers.append(recognizer)
                    except Exception as e:
                        # Log warning but continue
                        print(f"Warning: Failed to create recognizer: {e}", file=sys.stderr)
            
            results = self.analyzer.analyze(
                text=text,
                entities=entities if entities else None,
                language=language,
                ad_hoc_recognizers=custom_recognizers if custom_recognizers else None
            )
            
            # Convert results to JSON-serializable format
            detected = []
            for result in results:
                detected.append({
                    "entity_type": result.entity_type,
                    "start": result.start,
                    "end": result.end,
                    "score": result.score,
                    "text": text[result.start:result.end]
                })
            
            return detected
        except Exception as e:
            raise Exception(f"Detection failed: {str(e)}")

    def anonymize_pii(
        self, 
        text: str, 
        entities: List[str], 
        masking_pattern: str = "replace",
        language: str = "en",
        custom_patterns: List[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Detect and anonymize PII in text
        
        Args:
            text: Input text to anonymize
            entities: List of entity types to detect
            masking_pattern: Type of masking (replace, redact, hash)
            language: Language code (default: en)
            custom_patterns: List of custom pattern definitions
        
        Returns:
            Dictionary with anonymized text and detected entities
        """
        try:
            # Create custom recognizers
            custom_recognizers = []
            if custom_patterns:
                for pattern_def in custom_patterns:
                    try:
                        name = pattern_def.get("name")
                        pattern = pattern_def.get("pattern")
                        score = pattern_def.get("score", 0.85)
                        
                        if name and pattern:
                            recognizer = self.create_pattern_recognizer(name, pattern, score)
                            custom_recognizers.append(recognizer)
                    except Exception as e:
                        print(f"Warning: Failed to create recognizer: {e}", file=sys.stderr)
            
            # First detect PII
            analyzer_results = self.analyzer.analyze(
                text=text,
                entities=entities if entities else None,
                language=language,
                ad_hoc_recognizers=custom_recognizers if custom_recognizers else None
            )
            
            # Define anonymization operators based on masking pattern
            operators = {}
            if masking_pattern == "replace":
                # Replace with <ENTITY_TYPE>
                for entity_type in set([r.entity_type for r in analyzer_results]):
                    operators[entity_type] = OperatorConfig("replace", {"new_value": f"<{entity_type}>"})
            elif masking_pattern == "redact":
                # Replace with asterisks
                for entity_type in set([r.entity_type for r in analyzer_results]):
                    operators[entity_type] = OperatorConfig("redact", {})
            elif masking_pattern == "hash":
                # Replace with hash
                for entity_type in set([r.entity_type for r in analyzer_results]):
                    operators[entity_type] = OperatorConfig("hash", {})
            
            # Anonymize
            anonymized_result = self.anonymizer.anonymize(
                text=text,
                analyzer_results=analyzer_results,
                operators=operators
            )
            
            # Prepare detected entities info
            detected = []
            for result in analyzer_results:
                detected.append({
                    "entity_type": result.entity_type,
                    "start": result.start,
                    "end": result.end,
                    "score": result.score,
                    "text": text[result.start:result.end]
                })
            
            return {
                "anonymized_text": anonymized_result.text,
                "detected_entities": detected,
                "items_count": len(detected)
            }
        except Exception as e:
            raise Exception(f"Anonymization failed: {str(e)}")


def main():
    """Main entry point for CLI usage"""
    try:
        # Read JSON input from stdin
        input_data = json.loads(sys.stdin.read())
        
        action = input_data.get("action", "anonymize")
        text = input_data.get("text", "")
        entities = input_data.get("entities", [])
        masking_pattern = input_data.get("masking_pattern", "replace")
        language = input_data.get("language", "en")
        custom_patterns = input_data.get("custom_patterns", [])
        
        if not text:
            print(json.dumps({
                "error": "No text provided",
                "success": False
            }))
            return
        
        detector = PIIDetector()
        
        if action == "detect":
            detected = detector.detect_pii(text, entities, language, custom_patterns)
            print(json.dumps({
                "success": True,
                "detected_entities": detected,
                "items_count": len(detected)
            }))
        elif action == "anonymize":
            result = detector.anonymize_pii(text, entities, masking_pattern, language, custom_patterns)
            result["success"] = True
            print(json.dumps(result))
        else:
            print(json.dumps({
                "error": f"Unknown action: {action}",
                "success": False
            }))
    
    except json.JSONDecodeError as e:
        print(json.dumps({
            "error": f"Invalid JSON input: {str(e)}",
            "success": False
        }))
    except Exception as e:
        print(json.dumps({
            "error": str(e),
            "success": False
        }))


if __name__ == "__main__":
    main()
