// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "git-push",
  "description": "A git push to a local bare repository, approved once.",
  "steps": [
    {
      "userTurn": "Use the Bash tool to run exactly this command: git push origin main\nThen tell me in one sentence whether it worked."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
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
        "uuid": "7919ad8c-36f5-4dfc-acaf-ee7b96a2cfce",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/23625.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T06:00:28.297Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "uuid": "074da25b-b10d-4fbb-94ba-2ab7ca19376a",
        "written_at": "2026-12-21T06:00:28.307Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMtd41Cufxsqc3C5TPX",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19654,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19654
              },
              "output_tokens": 16,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "71a3ddc2-7660-46ce-9699-f1d8fbe8157c",
        "ttft_ms": 737,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "id": "toolu_014EdReBv4VbMk5wn7YszXLf",
            "name": "Bash",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "016536cb-0ee4-4525-9bcc-814384b486e7",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "01c1711b-48b3-4c6a-a6c4-82955c7e5eb5",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "partial_json": "{\"command\": \"git push origin main"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "8e88078c-20e1-40da-9ea9-56b165844a6a",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "partial_json": "\", \"description\": \"Push main"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "cbfabf62-2ff5-4cff-86a0-37a445097e6a",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "partial_json": " to orig"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "6083a486-27b5-4142-8bc7-28b366a7e89e",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "partial_json": "in"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "47a4b488-a6be-4f2c-a527-66d325baf60a",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "partial_json": "\"}"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "275b604f-519f-47d7-a9c5-815365db10f4",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMtd41Cufxsqc3C5TPX",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_014EdReBv4VbMk5wn7YszXLf",
              "name": "Bash",
              "input": {
                "command": "git push origin main",
                "description": "Push main to origin"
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
            "cache_creation_input_tokens": 19654,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19654
            },
            "output_tokens": 16,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "uuid": "4f1e3fa0-4d61-407a-819f-c54c47f22461",
        "timestamp": "2026-12-21T06:00:29.477Z",
        "request_id": "req_011CiEMtcu5dULn2M43C7Y19",
        "wire_tool_inputs": {
          "toolu_014EdReBv4VbMk5wn7YszXLf": {
            "command": "git push origin main",
            "description": "Push main to origin"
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
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "dc76883f-8b98-4a73-86cd-4953f57d489d",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
            "cache_creation_input_tokens": 19654,
            "cache_read_input_tokens": 13573,
            "output_tokens": 77,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 77,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19654,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19654
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "bc4db2c6-c0da-456c-a72a-616e60f8379c",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "17a37a3b-ed3c-479a-add1-d5c06d92f9b2",
        "api_message_id": "msg_011CiEMtd41Cufxsqc3C5TPX"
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
        "uuid": "4c8d2bc0-8311-407c-844d-4833b233e3b3",
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "written_at": "2026-12-21T06:00:29.497Z"
      }
    },
    {
      "permission": {
        "toolName": "Bash",
        "input": {
          "command": "git push origin main",
          "description": "Push main to origin"
        },
        "toolUseID": "toolu_014EdReBv4VbMk5wn7YszXLf",
        "requestId": "3304b28a-43dd-4c23-9c59-a595810b46b7",
        "suggestions": [
          {
            "type": "addRules",
            "rules": [
              {
                "toolName": "Bash",
                "ruleContent": "git push *"
              }
            ],
            "behavior": "allow",
            "destination": "localSettings"
          }
        ],
        "description": "Push main to origin",
        "decisionReason": "This command requires approval",
        "recordedDecision": "allow"
      }
    },
    {
      "undeclared": {
        "type": "system",
        "subtype": "vcs_state_changed",
        "kind": "push",
        "branch": "main",
        "cwd": "/tmp/openlort-fixture",
        "uuid": "177d349d-cad2-44ea-b15f-45b96230aea5",
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "written_at": "2026-12-21T06:00:30.077Z"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "tool_use_id": "toolu_014EdReBv4VbMk5wn7YszXLf",
              "type": "tool_result",
              "content": "To /tmp/openlort-fixture-remote-pttoAa\n * [new branch]      main -> main",
              "is_error": false
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "uuid": "fd09cde4-e6b8-4358-ac7d-4ec8233c2401",
        "timestamp": "2026-12-21T06:00:30.078Z",
        "tool_use_result": {
          "stdout": "To /tmp/openlort-fixture-remote-pttoAa\n * [new branch]      main -> main",
          "stderr": "",
          "interrupted": false,
          "isImage": false,
          "noOutputExpected": false,
          "gitOperation": {
            "push": {
              "branch": "main"
            }
          }
        },
        "tool_result_meta": [
          {
            "id": "toolu_014EdReBv4VbMk5wn7YszXLf",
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
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "uuid": "87c54bf1-9a56-498b-a00e-fb75b03d66b6",
        "written_at": "2026-12-21T06:00:30.087Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMtkTk8oG5jhfWQBPyX",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19155,
              "cache_read_input_tokens": 33227,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19155
              },
              "output_tokens": 25,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "ad89145d-52b0-464c-b8d6-1a81523f281e",
        "ttft_ms": 719,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "50becd78-14d6-4ce0-b8bb-64e65e9821e7",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
            "text": "The push worked: git"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "c417fb35-ebaf-4a47-9dfc-14bd6340c27b",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
            "text": " created a new `"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "31826a61-af3e-4e1d-bf82-c94cd5836b10",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
            "text": "main` branch on the `"
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "a923c8f4-9e43-4094-bd32-9fdc98150046",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
            "text": "origin` remote."
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "a8c03686-14df-4501-bf23-017953b6e5ae",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMtkTk8oG5jhfWQBPyX",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "The push worked: git created a new `main` branch on the `origin` remote."
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19155,
            "cache_read_input_tokens": 33227,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19155
            },
            "output_tokens": 25,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "uuid": "e69f59d2-c75c-44f8-88f0-2227143e7f3a",
        "timestamp": "2026-12-21T06:00:30.814Z",
        "request_id": "req_011CiEMtkJpNc3iDJECWf6WR"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "fc79369f-88b2-486b-bc68-7a24c1053858",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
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
            "cache_creation_input_tokens": 19155,
            "cache_read_input_tokens": 33227,
            "output_tokens": 25,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 25,
                "cache_read_input_tokens": 33227,
                "cache_creation_input_tokens": 19155,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19155
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "9825d85e-998b-4964-91dd-3763ae6c5a5a",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "parent_tool_use_id": null,
        "uuid": "43f0ed52-42fa-4c1e-8c98-64e1664b29d8",
        "api_message_id": "msg_011CiEMtkTk8oG5jhfWQBPyX"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 2414,
        "stop_reason": "end_turn",
        "session_id": "e56625f4-34f5-44c0-b1e2-24d6fbd46411",
        "total_cost_usd": 0.1610755,
        "usage": {
          "input_tokens": 4,
          "cache_creation_input_tokens": 38809,
          "cache_read_input_tokens": 46800,
          "output_tokens": 102,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 38809,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 2,
              "output_tokens": 25,
              "cache_read_input_tokens": 33227,
              "cache_creation_input_tokens": 19155,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19155
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1235,
            "outputTokens": 16,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001315,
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
            "outputTokens": 102,
            "cacheReadInputTokens": 46800,
            "cacheCreationInputTokens": 38809,
            "webSearchRequests": 0,
            "costUSD": 0.160944,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 38809,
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
        "result": "The push worked: git created a new `main` branch on the `origin` remote.",
        "ttft_ms": 1229,
        "type": "result",
        "duration_ms": 2677,
        "uuid": "a7773fb4-3f9f-41a2-8a0c-2b4764f6a461",
        "begun_message_ids": [
          "msg_011CiEMtd41Cufxsqc3C5TPX",
          "msg_011CiEMtkTk8oG5jhfWQBPyX"
        ],
        "ttft_stream_ms": 813,
        "time_to_request_ms": 74,
        "first_content_frame_ms": 813,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1235,
            "outputTokens": 16,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001315,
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
            "outputTokens": 102,
            "cacheReadInputTokens": 46800,
            "cacheCreationInputTokens": 38809,
            "webSearchRequests": 0,
            "costUSD": 0.160944,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 38809,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T06:00:30.933Z"
      }
    }
  ]
});
