// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "ask-question",
  "description": "Claude asks a question with AskUserQuestion and gets an answer.",
  "steps": [
    {
      "userTurn": "Before anything else, use the AskUserQuestion tool to ask me one question: which glass I want, with the options \"Shot glass\" and \"Rocks glass\". Then confirm my choice in one sentence."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "tools": [
          "AskUserQuestion",
          "Bash",
          "CronCreate",
          "CronDelete",
          "CronList",
          "Edit",
          "EnterPlanMode",
          "EnterWorktree",
          "ExitPlanMode",
          "ExitWorktree",
          "ListAgents",
          "Monitor",
          "NotebookEdit",
          "PushNotification",
          "Read",
          "RemoteTrigger",
          "ReportFindings",
          "ScheduleWakeup",
          "SendMessage",
          "Skill",
          "TaskStop",
          "ToolSearch",
          "WebSearch",
          "Workflow",
          "Write"
        ],
        "mcp_servers": [],
        "model": "claude-sonnet-5-5",
        "permissionMode": "default",
        "slash_commands": [
          "compact",
          "context",
          "cost",
          "example-skill"
        ],
        "terminal_slash_commands": [
          "doctor",
          "color",
          "focus",
          "reload-plugins"
        ],
        "apiKeySource": "none",
        "claude_code_version": "2.1.353",
        "output_style": "default",
        "agents": [
          "general-purpose",
          "Explore",
          "Plan"
        ],
        "skills": [
          "example-skill"
        ],
        "plugins": [],
        "capabilities": [
          "interrupt_receipt_v1",
          "interrupt_cancel_queued_v1",
          "interrupt_send_now_v1",
          "interrupt_requeue_taken_v1",
          "msg_lifecycle_v1",
          "request_marker_lists_v1",
          "ask_user_question_unanswered_v1",
          "lifecycle_wakeup_source_v1",
          "sdk_mcp_tools_list_changed",
          "sdk_mcp_manifests",
          "mcp_read_resource_v1",
          "mcp_tool_ui_meta_v1",
          "ui_surface_v1",
          "mcp_call_result_not_for_model_v1",
          "mcp_call_soft_error_result_v1",
          "mcp_call_check_permissions_v1",
          "voice_call_talk_line_v1",
          "voice_call_talk_line_v1:next",
          "withdrawn_files_note_v2",
          "withdrawn_tools_v1",
          "file_attachments_keep_existing_v1",
          "ui_pane_widget_v1",
          "reload_plugins_refuse_if_busy_v1",
          "get_usage_detached_v1",
          "ask_remote_control_permission_v1",
          "mcp_set_servers_starts_in_v1",
          "rewind_replaces_restart_v1",
          "rewind_replaces_restart_v2",
          "rewind_refuse_if_open_elsewhere_v1",
          "draft_activity_no_model_request_v1",
          "lifecycle_idle_v1",
          "comment_images_v1",
          "rewind_if_unanswered_v1",
          "send_to_project_menu_v1"
        ],
        "analytics_disabled": false,
        "product_feedback_disabled": false,
        "served_by_anthropic": true,
        "uuid": "b4c8dd8c-9543-4285-8493-a7316dfb1672",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/21799.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T05:55:49.709Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "uuid": "2b7285ec-e722-4ca8-a21f-d8f07b98b7b9",
        "written_at": "2026-12-21T05:55:49.710Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19535,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19535
              },
              "output_tokens": 24,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "641f535e-e172-4f3e-a35f-eee2bc028682",
        "ttft_ms": 764,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "tool_use",
            "id": "toolu_018MEem9KZE51BdtFXv9P1sN",
            "name": "AskUserQuestion",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "62ffbfd9-4d9d-40e0-bc9a-8bf50cfa5a22",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": ""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "c4bbf657-cc3c-41dd-a5da-a72f2a6b0d91",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "{\"questions\": [{\"question\":\""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "3dda0ee3-e2f5-49bc-a774-58f8057a6bb9",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "Which glass do"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "01785c7f-b427-4002-b987-4b4977d18400",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": " you want?\",\"header\":\""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "bc06a6f4-7818-4f48-b52e-c8faf9d5860f",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "Glass\",\"multiSelect"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "dd28a9c0-337e-4e7b-a4e8-a0466ecd3ddc",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "\":false,\"options\":[{"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "a565dd98-c727-47f6-aad3-716a719b3ab7",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "\"label\":\"Shot gl"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "0556ef17-d32d-4973-8e8b-be36b2d6130e",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "ass\",\"description\":\""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "ad7ab7a1-64eb-46b9-ab45-9d378779e5e7",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "Small gl"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "84ddeb0e-15f0-42cb-bfcb-625ff8cf9c3b",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "ass for a"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "47565590-3d55-4081-8dc6-79897f5a2505",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": " single shot.\""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "36ac6be6-a879-4e2b-99b3-4d06af65c299",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "},{\"label\":\"R"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "5cfb9b55-1e77-4b6a-8c2d-4e82b620866a",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "ocks glass\",\"description\":\""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "fd9f0888-e417-467f-9158-206ad7d9c714",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "Short"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "9cd5f84a-5e50-4119-af54-2732e21b9173",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": ", wide glass for drin"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "d745f07f-e87b-4d51-b820-ac53cd5ae22a",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "ks served over ice.\"}]"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "46f2eb39-9e30-4d02-ab1f-17b27a40cdc3",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "}]"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "7d07f559-7dc5-4b0f-8a47-1d2a9f7fd2e8",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "input_json_delta",
            "partial_json": "}"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "77b574d8-97eb-41ff-90be-d40371f5294d",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_018MEem9KZE51BdtFXv9P1sN",
              "name": "AskUserQuestion",
              "input": {
                "questions": [
                  {
                    "question": "Which glass do you want?",
                    "header": "Glass",
                    "multiSelect": false,
                    "options": [
                      {
                        "label": "Shot glass",
                        "description": "Small glass for a single shot."
                      },
                      {
                        "label": "Rocks glass",
                        "description": "Short, wide glass for drinks served over ice."
                      }
                    ]
                  }
                ]
              },
              "caller": {
                "type": "direct"
              }
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19535,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19535
            },
            "output_tokens": 24,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "uuid": "6ac33a7f-f26e-43f3-8ac2-baa0971b99c3",
        "timestamp": "2026-12-21T05:55:51.209Z",
        "request_id": "req_011CiEMY6D44LyaUjQHVszrc",
        "wire_tool_inputs": {
          "toolu_018MEem9KZE51BdtFXv9P1sN": {
            "questions": [
              {
                "question": "Which glass do you want?",
                "header": "Glass",
                "multiSelect": false,
                "options": [
                  {
                    "label": "Shot glass",
                    "description": "Small glass for a single shot."
                  },
                  {
                    "label": "Rocks glass",
                    "description": "Short, wide glass for drinks served over ice."
                  }
                ]
              }
            ]
          }
        }
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "df7b766e-aec4-4661-a3e2-dbd8950acc6f",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "delta": {
            "stop_reason": "tool_use",
            "stop_sequence": null,
            "stop_details": null,
            "container": null
          },
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19535,
            "cache_read_input_tokens": 13573,
            "output_tokens": 146,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 146,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19535,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19535
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "a47e3280-0693-4cfc-8f52-9145c73d3fa1",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "d95b07cf-ee9e-4efb-bb0c-94af015991a3",
        "api_message_id": "msg_011CiEMY6Lk2QmgrYV7Y3DuC"
      }
    },
    {
      "sdk": {
        "type": "rate_limit_event",
        "rate_limit_info": {
          "status": "allowed",
          "resetsAt": 1798261200,
          "rateLimitType": "seven_day",
          "overageStatus": "rejected",
          "overageDisabledReason": "org_level_disabled",
          "isUsingOverage": false,
          "unifiedWindows": {
            "seven_day": {
              "utilization": 0.2,
              "resetsAt": 1798261200,
              "status": "allowed"
            }
          },
          "usageScopes": {
            "others": {
              "264d05e766ec": {
                "utilization": 0,
                "resets_at": 1798261200,
                "at_limit": false
              }
            }
          }
        },
        "uuid": "67e30d5d-1957-41a1-adc2-263ee1580968",
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "written_at": "2026-12-21T05:55:51.218Z"
      }
    },
    {
      "question": {
        "input": {
          "questions": [
            {
              "question": "Which glass do you want?",
              "header": "Glass",
              "options": [
                {
                  "label": "Shot glass",
                  "description": "Small glass for a single shot."
                },
                {
                  "label": "Rocks glass",
                  "description": "Short, wide glass for drinks served over ice."
                }
              ],
              "multiSelect": false
            }
          ]
        },
        "toolUseID": "toolu_018MEem9KZE51BdtFXv9P1sN",
        "requestId": "ea8c8b3b-04e2-418a-8723-d1445b9f97b5",
        "recordedAnswers": {
          "Which glass do you want?": "Shot glass"
        }
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "type": "tool_result",
              "content": "Your questions have been answered: \"Which glass do you want?\"=\"Shot glass\". You can now continue with these answers in mind.",
              "tool_use_id": "toolu_018MEem9KZE51BdtFXv9P1sN"
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "uuid": "ff5c0380-efbf-44f8-82ee-f308027af1b8",
        "timestamp": "2026-12-21T05:55:51.366Z",
        "tool_use_result": {
          "questions": [
            {
              "question": "Which glass do you want?",
              "header": "Glass",
              "options": [
                {
                  "label": "Shot glass",
                  "description": "Small glass for a single shot."
                },
                {
                  "label": "Rocks glass",
                  "description": "Short, wide glass for drinks served over ice."
                }
              ],
              "multiSelect": false
            }
          ],
          "answers": {
            "Which glass do you want?": "Shot glass"
          }
        },
        "tool_result_meta": [
          {
            "id": "toolu_018MEem9KZE51BdtFXv9P1sN",
            "parts": [
              {
                "kind": "wording",
                "length": 35
              },
              {
                "kind": "wording",
                "length": 1
              },
              {
                "kind": "question",
                "length": 24
              },
              {
                "kind": "wording",
                "length": 3
              },
              {
                "kind": "answer",
                "length": 10
              },
              {
                "kind": "wording",
                "length": 1
              },
              {
                "kind": "wording",
                "length": 50
              }
            ],
            "permission_decision": {
              "decision": "accept",
              "source": "user_temporary"
            }
          }
        ]
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "uuid": "fd5752d4-2d3f-4936-aa93-a96830dedb82",
        "written_at": "2026-12-21T05:55:51.368Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMYCrQfZenBtodcrNzy",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19877,
              "cache_read_input_tokens": 33108,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19877
              },
              "output_tokens": 11,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "97ef7fc5-fe50-491a-8422-0edec35efd96",
        "ttft_ms": 852,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_start",
          "index": 0,
          "content_block": {
            "type": "text",
            "text": ""
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "8deeb7c1-665f-44d1-8028-bd4a6dfa40b4",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "You pic"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "e3f1ab07-00b5-4ea8-a330-eec6b3a4fbd3",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "ked the"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "f2afec35-7d37-473d-8d38-8eecb10047f2",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": " sh"
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "cea2c851-0553-49ce-8060-86369cef652c",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_delta",
          "index": 0,
          "delta": {
            "type": "text_delta",
            "text": "ot glass."
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "7c6eb7d4-7a55-4fac-8cf4-ab86fb52ada0",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMYCrQfZenBtodcrNzy",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "You picked the shot glass."
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19877,
            "cache_read_input_tokens": 33108,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19877
            },
            "output_tokens": 11,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "uuid": "dbcdc59b-62ce-4c09-935e-985a5c3fdbfa",
        "timestamp": "2026-12-21T05:55:52.226Z",
        "request_id": "req_011CiEMYChymQ6riPbzf3exK"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "0575e3ed-b756-4a38-b765-2d13e9792362",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_delta",
          "delta": {
            "stop_reason": "end_turn",
            "stop_sequence": null,
            "stop_details": null,
            "container": null
          },
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19877,
            "cache_read_input_tokens": 33108,
            "output_tokens": 11,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 11,
                "cache_read_input_tokens": 33108,
                "cache_creation_input_tokens": 19877,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19877
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "377eedd9-9b0e-4176-98db-0760c6829d7b",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "parent_tool_use_id": null,
        "uuid": "eba8da94-e6e3-4f5d-990e-6cbdd73360e2",
        "api_message_id": "msg_011CiEMYCrQfZenBtodcrNzy"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 2648,
        "stop_reason": "end_turn",
        "session_id": "6cb70df3-6f97-4190-8a08-72f8ca1dcd0e",
        "total_cost_usd": 0.1640278,
        "usage": {
          "input_tokens": 4,
          "cache_creation_input_tokens": 39412,
          "cache_read_input_tokens": 46681,
          "output_tokens": 157,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 39412,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 2,
              "output_tokens": 11,
              "cache_read_input_tokens": 33108,
              "cache_creation_input_tokens": 19877,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19877
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1262,
            "outputTokens": 15,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001337,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 0,
            "canonicalModel": "claude-haiku-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          },
          "claude-sonnet-5-5": {
            "inputTokens": 4,
            "outputTokens": 157,
            "cacheReadInputTokens": 46681,
            "cacheCreationInputTokens": 39412,
            "webSearchRequests": 0,
            "costUSD": 0.1638941,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 39412,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "permission_denials": [],
        "terminal_reason": "completed",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "subagent_stats": {
          "spawned": 0,
          "requested": {
            "background": 0,
            "foreground": 0,
            "unset": 0
          },
          "started_in_background": 0,
          "max_depth": 0,
          "spawned_by_subagents": 0,
          "completed": 0,
          "failed": 0,
          "killed": {
            "parent": 0,
            "user": 0,
            "system": 0
          },
          "refused": {
            "depth_limit": 0,
            "concurrency_limit": 0,
            "budget": 0
          },
          "by_type": {}
        },
        "safety_stops": 0,
        "is_error": false,
        "num_turns": 2,
        "subtype": "success",
        "api_error_status": null,
        "result": "You picked the shot glass.",
        "ttft_ms": 1512,
        "type": "result",
        "duration_ms": 2611,
        "uuid": "d2e1474a-cfbb-4df9-87ae-738d463324a5",
        "begun_message_ids": [
          "msg_011CiEMY6Lk2QmgrYV7Y3DuC",
          "msg_011CiEMYCrQfZenBtodcrNzy"
        ],
        "ttft_stream_ms": 886,
        "time_to_request_ms": 123,
        "first_content_frame_ms": 887,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1262,
            "outputTokens": 15,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001337,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 0,
            "canonicalModel": "claude-haiku-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          },
          "claude-sonnet-5-5": {
            "inputTokens": 4,
            "outputTokens": 157,
            "cacheReadInputTokens": 46681,
            "cacheCreationInputTokens": 39412,
            "webSearchRequests": 0,
            "costUSD": 0.1638941,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 39412,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T05:55:52.311Z"
      }
    }
  ]
});
