// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "bash-permission",
  "description": "A Bash command that needs approval, approved once, and its output.",
  "steps": [
    {
      "userTurn": "Use the Bash tool to run exactly this command: echo \"one Malört, neat\" > tab.txt && cat tab.txt\nThen tell me what it printed."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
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
        "uuid": "0f228b49-ee53-4028-9ae2-52308f794bef",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/21614.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T05:55:46.267Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "uuid": "509d0796-ca53-4312-9f0e-4199cb8447c9",
        "written_at": "2026-12-21T05:55:46.269Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMXqNagJ7xcNGicU1PJ",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19525,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19525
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f7e2edfc-7d2e-44aa-9ec3-5d9d3355ea4e",
        "ttft_ms": 958,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "id": "toolu_013LBkd7jCpvXnesB5NBmLyL",
            "name": "Bash",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f39d70e0-86a1-4843-8e58-388ecb82a5e5",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "1d9280d7-409d-4bd2-a466-6410552ae8d2",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": "{\"command\": \"echo \\\"one"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "dff3ea5c-b360-4ddb-b03e-31eef14da4e6",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": " Malört, neat\\\" > t"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f8c4b0aa-0c47-47be-8779-c78b83ecec9c",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": "ab.txt && cat t"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "e603dbd6-7eb7-46bd-b426-ebc6ff023c4a",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": "ab.txt"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "390acde9-405e-4cb7-9de2-c56d952d2f15",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": "\", \"description\": \"Write text"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "75669cac-bd99-45d3-b8d4-63a10b8e76e2",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": " to t"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "74ae8074-c448-4b69-be0d-9eb21a9cfbcc",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": "ab.txt and print"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "68a17f1b-830d-47ba-a9de-08e59aa9b6d1",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "partial_json": " it"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f4da1198-24c6-46b6-9ba8-89f4950d702b",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f5659dfe-f945-4eba-ab44-c9f623afdc01",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMXqNagJ7xcNGicU1PJ",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_013LBkd7jCpvXnesB5NBmLyL",
              "name": "Bash",
              "input": {
                "command": "echo \"one Malört, neat\" > tab.txt && cat tab.txt",
                "description": "Write text to tab.txt and print it"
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
            "cache_creation_input_tokens": 19525,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19525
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "uuid": "969792fb-2e92-46e0-a182-7ce717a56458",
        "timestamp": "2026-12-21T05:55:47.791Z",
        "request_id": "req_011CiEMXqDAFAUjjwYfWCrFY",
        "wire_tool_inputs": {
          "toolu_013LBkd7jCpvXnesB5NBmLyL": {
            "command": "echo \"one Malört, neat\" > tab.txt && cat tab.txt",
            "description": "Write text to tab.txt and print it"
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "dec06f16-7b88-433c-b779-718a6e8cecda",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
            "cache_creation_input_tokens": 19525,
            "cache_read_input_tokens": 13573,
            "output_tokens": 103,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 103,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19525,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19525
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "ff2d7e7c-735e-46ea-9c2b-797c6022d44b",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "14d6ef8e-a574-4e63-80ba-f583c23d3fe3",
        "api_message_id": "msg_011CiEMXqNagJ7xcNGicU1PJ"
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
        "uuid": "f9ef844e-2da4-49bf-88de-1f1de5e42bd3",
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "written_at": "2026-12-21T05:55:47.801Z"
      }
    },
    {
      "permission": {
        "toolName": "Bash",
        "input": {
          "command": "echo \"one Malört, neat\" > tab.txt && cat tab.txt",
          "description": "Write text to tab.txt and print it"
        },
        "toolUseID": "toolu_013LBkd7jCpvXnesB5NBmLyL",
        "requestId": "bd3fb833-db8c-4557-8b73-e7c8fae2758d",
        "suggestions": [
          {
            "type": "addRules",
            "rules": [
              {
                "toolName": "Bash",
                "ruleContent": "echo \"one Malört, neat\" > tab.txt && cat tab.txt"
              }
            ],
            "behavior": "allow",
            "destination": "localSettings"
          },
          {
            "type": "addDirectories",
            "directories": [
              "/tmp/openlort-fixture"
            ],
            "destination": "session"
          }
        ],
        "description": "Write text to tab.txt and print it",
        "recordedDecision": "allow"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "tool_use_id": "toolu_013LBkd7jCpvXnesB5NBmLyL",
              "type": "tool_result",
              "content": "one Malört, neat",
              "is_error": false
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "uuid": "c3da27fc-74df-4026-9dde-a3ddd8704bda",
        "timestamp": "2026-12-21T05:55:48.172Z",
        "tool_use_result": {
          "stdout": "one Malört, neat",
          "stderr": "",
          "interrupted": false,
          "isImage": false,
          "noOutputExpected": false
        },
        "tool_result_meta": [
          {
            "id": "toolu_013LBkd7jCpvXnesB5NBmLyL",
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "uuid": "c081def0-f6ac-4a5f-bbae-bfccfa42ba92",
        "written_at": "2026-12-21T05:55:48.177Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiEMXyCd5u1e6SSAsou4T",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19797,
              "cache_read_input_tokens": 33098,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19797
              },
              "output_tokens": 49,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "ccd7f213-cdcb-4cbc-8758-509e3b2e8c47",
        "ttft_ms": 901,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "64a559c4-d8bd-4876-9377-a764a697edbd",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": "The command printed:"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "6cbd0ead-7206-4e5a-bfb1-6d9d31ed48ee",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": "\n\n```\none Malört,"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "6ce37bf5-4868-44cc-94a0-4c25512d0364",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": " neat\n```\n\nIt w"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "a4ed2c59-bd1f-4976-b2a4-4b0aedcc4054",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": "rote that"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "5c10e260-3a93-414c-912a-8ed6f1c851ca",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": " line"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f878e1f9-dae7-4c94-bcb7-603cba7d951c",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": " to `tab.txt`"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "2c1aee42-d6af-4b82-aa97-095f61413be0",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": " in the working directory, then `"
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "4d0afc30-d7ca-421a-84c4-d2851a80f42f",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "text": "cat` read it back."
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "95dd1532-4e1e-49d6-bc55-991a390ffb70",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiEMXyCd5u1e6SSAsou4T",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "The command printed:\n\n```\none Malört, neat\n```\n\nIt wrote that line to `tab.txt` in the working directory, then `cat` read it back."
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 19797,
            "cache_read_input_tokens": 33098,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19797
            },
            "output_tokens": 49,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "uuid": "226c98cd-60aa-49b1-8adf-dc749780896b",
        "timestamp": "2026-12-21T05:55:49.085Z",
        "request_id": "req_011CiEMXy4CDUYbAd8JD4P2g"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "0ce8a579-c17b-49e3-9995-78f21fcc7d96",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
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
            "cache_creation_input_tokens": 19797,
            "cache_read_input_tokens": 33098,
            "output_tokens": 49,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 49,
                "cache_read_input_tokens": 33098,
                "cache_creation_input_tokens": 19797,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19797
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "c75cdaee-41b7-4ea4-a30f-b6b956e8352e",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "parent_tool_use_id": null,
        "uuid": "f5eb7460-a8f8-4de0-9bde-8b61dc718792",
        "api_message_id": "msg_011CiEMXyCd5u1e6SSAsou4T"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 2938,
        "stop_reason": "end_turn",
        "session_id": "71a1f099-f00b-46d9-b46d-32e1ae1cf881",
        "total_cost_usd": 0.16361599999999998,
        "usage": {
          "input_tokens": 4,
          "cache_creation_input_tokens": 39322,
          "cache_read_input_tokens": 46671,
          "output_tokens": 152,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 39322,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 2,
              "output_tokens": 49,
              "cache_read_input_tokens": 33098,
              "cache_creation_input_tokens": 19797,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19797
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1249,
            "outputTokens": 16,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001329,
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
            "outputTokens": 152,
            "cacheReadInputTokens": 46671,
            "cacheCreationInputTokens": 39322,
            "webSearchRequests": 0,
            "costUSD": 0.1634831,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 39322,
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
        "result": "The command printed:\n\n```\none Malört, neat\n```\n\nIt wrote that line to `tab.txt` in the working directory, then `cat` read it back.",
        "ttft_ms": 1536,
        "type": "result",
        "duration_ms": 2920,
        "uuid": "c8e0e03c-ef32-4e3d-9493-6ba209321356",
        "begun_message_ids": [
          "msg_011CiEMXqNagJ7xcNGicU1PJ",
          "msg_011CiEMXyCd5u1e6SSAsou4T"
        ],
        "ttft_stream_ms": 1017,
        "time_to_request_ms": 59,
        "first_content_frame_ms": 1017,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1249,
            "outputTokens": 16,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.0001329,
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
            "outputTokens": 152,
            "cacheReadInputTokens": 46671,
            "cacheCreationInputTokens": 39322,
            "webSearchRequests": 0,
            "costUSD": 0.1634831,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 39322,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T05:55:49.178Z"
      }
    }
  ]
});
