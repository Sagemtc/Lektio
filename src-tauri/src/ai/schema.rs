use serde_json::{json, Value};

pub fn quiz_response_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["language", "insufficientMaterialNote", "questions"],
        "properties": {
            "language": { "type": "string" },
            "insufficientMaterialNote": { "type": ["string", "null"] },
            "questions": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                        "question",
                        "type",
                        "difficulty",
                        "cognitiveLevel",
                        "topic",
                        "options",
                        "correctAnswer",
                        "acceptableAlternatives",
                        "gradingCriteria",
                        "partialCreditGuidance",
                        "matchingPairs",
                        "orderingItems",
                        "explanation",
                        "misconceptionNote",
                        "source"
                    ],
                    "properties": {
                        "question": { "type": "string" },
                        "type": {
                            "type": "string",
                            "enum": [
                                "single_choice",
                                "multiple_select",
                                "true_false",
                                "short_answer",
                                "fill_in_blank",
                                "matching",
                                "ordering"
                            ]
                        },
                        "difficulty": {
                            "type": "string",
                            "enum": ["easy", "medium", "hard"]
                        },
                        "cognitiveLevel": {
                            "type": "string",
                            "enum": ["factual", "conceptual", "application", "reasoning"]
                        },
                        "topic": { "type": "string" },
                        "options": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "correctAnswer": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "acceptableAlternatives": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "gradingCriteria": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["concept", "weight", "required"],
                                "properties": {
                                    "concept": { "type": "string" },
                                    "weight": { "type": "number", "minimum": 0, "maximum": 1 },
                                    "required": { "type": "boolean" }
                                }
                            }
                        },
                        "partialCreditGuidance": { "type": "string" },
                        "matchingPairs": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["left", "right"],
                                "properties": {
                                    "left": { "type": "string" },
                                    "right": { "type": "string" }
                                }
                            }
                        },
                        "orderingItems": {
                            "type": "array",
                            "items": { "type": "string" }
                        },
                        "explanation": { "type": "string" },
                        "misconceptionNote": { "type": "string" },
                        "source": {
                            "type": "object",
                            "additionalProperties": false,
                            "required": ["filename", "page", "section", "excerpt"],
                            "properties": {
                                "filename": { "type": "string" },
                                "page": { "type": ["integer", "null"] },
                                "section": { "type": ["string", "null"] },
                                "excerpt": { "type": ["string", "null"] }
                            }
                        }
                    }
                }
            }
        }
    })
}

pub fn short_answer_grading_json_schema() -> Value {
    json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["status", "score", "feedback", "misconception", "criteriaResults"],
        "properties": {
            "status": {
                "type": "string",
                "enum": ["correct", "partial", "incorrect"]
            },
            "score": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
            },
            "feedback": { "type": "string" },
            "misconception": { "type": ["string", "null"] },
            "criteriaResults": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["concept", "met", "note"],
                    "properties": {
                        "concept": { "type": "string" },
                        "met": { "type": "boolean" },
                        "note": { "type": "string" }
                    }
                }
            }
        }
    })
}
