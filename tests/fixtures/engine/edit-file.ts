// Recorded from Claude Code 2.1.353 by scripts/record-fixture.ts; do not edit by hand.
import { defineScenario } from '../../../src/engine/claude/scripted/scenario';

export default defineScenario({
  "name": "edit-file",
  "description": "An Edit to a file in the project, approved once.",
  "steps": [
    {
      "userTurn": "Use the Edit tool to change \"one Malört\" to \"two Malörts\" in tab.txt. Then say done in one short sentence."
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "init",
        "cwd": "/tmp/openlort-fixture",
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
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
        "uuid": "f1a8f690-4bc3-4ab6-af88-bed15d932f0b",
        "sandbox_enabled": false,
        "memory_paths": {
          "auto": "/Users/someone/.claude/projects/-tmp-openlort-fixture/memory/"
        },
        "original_cwd": "/tmp/openlort-fixture",
        "additional_directories": [],
        "messaging_socket_path": "/tmp/cc-socks/57541.sock",
        "fast_mode_state": "off",
        "fast_mode_disabled_reason": "sdk_opt_in_required",
        "per_turn_effort_active": true,
        "ultrathink_available": false,
        "ultrathink_typed_raises": false,
        "view_mode": "default",
        "written_at": "2026-12-21T07:14:22.311Z"
      }
    },
    {
      "sdk": {
        "type": "system",
        "subtype": "status",
        "status": "requesting",
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "922635fc-0bf0-40eb-aba1-bb643bb3c5ef",
        "written_at": "2026-12-21T07:14:22.317Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiETXUgqHgTokee3T4MPo",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 19522,
              "cache_read_input_tokens": 13573,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 19522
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "9575f501-124c-4e03-a33c-4200ec1e0346",
        "ttft_ms": 784,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
            "id": "toolu_01PgMzit5Lcg53SgzwWpD3EM",
            "name": "Read",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "7422140b-0f2b-4790-8294-60f6c50945f5",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "57e3c53c-1e03-41b2-b3fd-086d212f86bd",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
            "partial_json": "{\"file_path\": \"/tmp/openlort-fixture"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "c8f18875-cdc4-452e-98a0-67d8534eb166",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "d281c45e-011f-4fb1-b81f-9fb89519af32",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "2b85a59b-52f2-464c-8ae1-4a4f2be8dc54",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "7729ae5e-fa06-4552-84ea-0fd3f86f9713",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "68d641c6-59de-4f34-873b-0207a0a974c9",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "63409181-0c5c-42e2-aba6-3aebd408509e",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "0549f929-bc3a-402a-b757-92a6b98daa40",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "ca83c669-c43c-4460-8038-fcba80508115",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "ec2c6fef-db18-48e9-b6ac-f3bd8f4f66fc",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
            "partial_json": "/tab.txt"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "9f8bb569-a9ef-4768-8d23-6bef9f1db62f",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "cff8421f-b018-4b01-b82d-d35626b6c6e6",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiETXUgqHgTokee3T4MPo",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_01PgMzit5Lcg53SgzwWpD3EM",
              "name": "Read",
              "input": {
                "file_path": "/tmp/openlort-fixture/tab.txt"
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
            "cache_creation_input_tokens": 19522,
            "cache_read_input_tokens": 13573,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 19522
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "79faa687-696a-46e9-968e-61bc86844de7",
        "timestamp": "2026-12-21T07:14:23.586Z",
        "request_id": "req_011CiETXUQTwyjKkidztiS4s",
        "wire_tool_inputs": {
          "toolu_01PgMzit5Lcg53SgzwWpD3EM": {
            "file_path": "/tmp/openlort-fixture/tab.txt"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "48818de6-fae1-4229-86a8-49414e16585c",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
            "cache_creation_input_tokens": 19522,
            "cache_read_input_tokens": 13573,
            "output_tokens": 113,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 113,
                "cache_read_input_tokens": 13573,
                "cache_creation_input_tokens": 19522,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 19522
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "1f6dbdc7-8f49-41da-ae2f-0a1c1da22c38",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "d22d4599-9623-4ed9-a100-35d5f2c3f6cc",
        "api_message_id": "msg_011CiETXUgqHgTokee3T4MPo"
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
              "utilization": 0.22,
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
        "uuid": "93bf03b2-22e8-4c74-9507-ea81497335eb",
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "written_at": "2026-12-21T07:14:23.602Z"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "tool_use_id": "toolu_01PgMzit5Lcg53SgzwWpD3EM",
              "type": "tool_result",
              "content": "1\tone Malört\n2\t"
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "f8502db8-fe73-4897-91af-5c7564e45f1a",
        "timestamp": "2026-12-21T07:14:23.616Z",
        "tool_use_result": {
          "type": "text",
          "file": {
            "filePath": "/tmp/openlort-fixture/tab.txt",
            "content": "one Malört\n",
            "numLines": 2,
            "startLine": 1,
            "totalLines": 2
          }
        },
        "tool_result_meta": [
          {
            "id": "toolu_01PgMzit5Lcg53SgzwWpD3EM",
            "permission_decision": {
              "decision": "accept",
              "source": "user_permanent",
              "reason_type": "rule"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "05b957f3-e837-452a-9be6-d824adb2c261",
        "written_at": "2026-12-21T07:14:23.625Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiETXZvbhABVc1eurS7jK",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 17221,
              "cache_read_input_tokens": 33095,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 17221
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "448e2ae2-790f-434f-a4c1-2c41b85c76b3",
        "ttft_ms": 580,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "id": "toolu_01QFBxCJbuBZMAamctEZ5Pyr",
            "name": "Edit",
            "input": {},
            "caller": {
              "type": "direct"
            }
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "3e9451ce-0025-49b2-9594-58a8ce169610",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "32773544-c405-461f-939b-10cb629c17ae",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": "{\"file_path\": \"/tmp/openlort-fixture"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "35e4c42c-19ff-45e2-8178-701185e5e6aa",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "680c09ac-5a18-4ea4-8fe1-689639555a24",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "aa07d7ec-e88b-4eb5-bba6-e18e8045a390",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "82b801eb-7776-4e93-a2c3-f786021a7249",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "fa97376d-9a4c-4280-8272-c767d1284847",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "52fbf3fa-5cc3-4823-b477-4daefabaa324",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "dcc6c389-c34a-4a1a-9055-7a8a146217cf",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "0fa25567-abcb-4fcd-96b7-3f6c67020e4b",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "0de3f5e5-3a59-4968-84bd-e32a1f1b518f",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "521c1324-6afb-459d-9851-f44732667bba",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "1518b192-a855-4924-93bc-250dc4c9ab2c",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "9f4fb557-3dd6-4c3d-99c9-0951932f648f",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "45eff8ad-865c-4826-b900-2a8e261195c8",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "c6db485f-c6b3-4c72-9392-72223f8b2efd",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "73db2949-91e5-4951-b683-384dc16faac1",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "26ed5349-eadc-4364-a68e-9bc70a1cdfac",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "6126461d-6489-4c9e-a79e-f476c8884ba1",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "405b1f11-d277-4fb8-8763-d6291f439e7a",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "4c3a4504-bf3d-46eb-ae09-8c04b8fbb564",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "6089eae7-f092-41bf-b09f-6ed890ed0565",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": "/tab.tx"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "3b628f7c-e0f6-48ae-8bf3-4965d7287bc2",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": "t"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "3bcf58a3-6897-441c-acac-a8a311899cd6",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": "\", \"old_string\": \"one"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "4c5a6058-bb77-4bd4-8dc4-4abec170433a",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": " Malört"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "d74afe50-48db-4beb-aea9-7c646d904679",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "partial_json": "\", \"new_string\": \"two Malörts"
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "45630df8-b503-4c10-9379-8d5b80011e00",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "5d6d37c7-a9da-4296-bffa-fc4e3d1a1f3f",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiETXZvbhABVc1eurS7jK",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "tool_use",
              "id": "toolu_01QFBxCJbuBZMAamctEZ5Pyr",
              "name": "Edit",
              "input": {
                "replace_all": false,
                "file_path": "/tmp/openlort-fixture/tab.txt",
                "old_string": "one Malört",
                "new_string": "two Malörts"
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
            "cache_creation_input_tokens": 17221,
            "cache_read_input_tokens": 33095,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 17221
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "6ad3073c-b457-4ce6-8fe3-57b3853f57ad",
        "timestamp": "2026-12-21T07:14:25.255Z",
        "request_id": "req_011CiETXZnAkzUhxmHmackce",
        "wire_tool_inputs": {
          "toolu_01QFBxCJbuBZMAamctEZ5Pyr": {
            "file_path": "/tmp/openlort-fixture/tab.txt",
            "old_string": "one Malört",
            "new_string": "two Malörts"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "d14bf60e-289d-4f13-af68-bde1b01c2d88",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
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
            "cache_creation_input_tokens": 17221,
            "cache_read_input_tokens": 33095,
            "output_tokens": 167,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 167,
                "cache_read_input_tokens": 33095,
                "cache_creation_input_tokens": 17221,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 17221
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "6a6503b8-5036-4669-a9e7-4d308f85ea77",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "a08555aa-cfd6-44d3-b513-4ca9fb24a64f",
        "api_message_id": "msg_011CiETXZvbhABVc1eurS7jK"
      }
    },
    {
      "sdk": {
        "type": "user",
        "message": {
          "role": "user",
          "content": [
            {
              "tool_use_id": "toolu_01QFBxCJbuBZMAamctEZ5Pyr",
              "type": "tool_result",
              "content": "The file /tmp/openlort-fixture/tab.txt has been updated successfully. (file state is current in your context — no need to Read it back)"
            }
          ]
        },
        "parent_tool_use_id": null,
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "d1781688-a226-4b50-aaf8-8f4359da60b0",
        "timestamp": "2026-12-21T07:14:25.330Z",
        "tool_use_result": {
          "filePath": "/tmp/openlort-fixture/tab.txt",
          "oldString": "one Malört",
          "newString": "two Malörts",
          "originalFile": "one Malört\n",
          "structuredPatch": [
            {
              "oldStart": 1,
              "oldLines": 1,
              "newStart": 1,
              "newLines": 1,
              "lines": [
                "-one Malört",
                "+two Malörts"
              ]
            }
          ],
          "userModified": false,
          "replaceAll": false
        },
        "tool_result_meta": [
          {
            "id": "toolu_01QFBxCJbuBZMAamctEZ5Pyr",
            "permission_decision": {
              "decision": "accept",
              "source": "user_permanent",
              "reason_type": "rule"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "28cfc657-eedb-41d6-bf91-ea9c341fa69c",
        "written_at": "2026-12-21T07:14:25.332Z"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_start",
          "message": {
            "model": "claude-sonnet-5-5",
            "id": "msg_011CiETXhBf8CtnvrNc61J4p",
            "type": "message",
            "role": "assistant",
            "content": [],
            "container": null,
            "stop_reason": null,
            "stop_sequence": null,
            "stop_details": null,
            "usage": {
              "input_tokens": 2,
              "cache_creation_input_tokens": 3431,
              "cache_read_input_tokens": 50316,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 3431
              },
              "output_tokens": 5,
              "service_tier": "standard",
              "inference_geo": "global",
              "speed": "standard"
            },
            "input_transformations": [],
            "diagnostics": null,
            "context_management": null
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "066f5716-1b7f-4cf4-aa70-b400b569d5f6",
        "ttft_ms": 533,
        "thinking_display": "summarized",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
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
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "0dd44ac2-6d19-45c2-8b13-ccc4e2612633",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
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
            "text": "Done."
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "fc4bf75b-00ea-473c-b604-7de1d113f626",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
      }
    },
    {
      "sdk": {
        "type": "assistant",
        "message": {
          "model": "claude-sonnet-5-5",
          "id": "msg_011CiETXhBf8CtnvrNc61J4p",
          "type": "message",
          "role": "assistant",
          "content": [
            {
              "type": "text",
              "text": "Done."
            }
          ],
          "container": null,
          "stop_reason": null,
          "stop_sequence": null,
          "stop_details": null,
          "usage": {
            "input_tokens": 2,
            "cache_creation_input_tokens": 3431,
            "cache_read_input_tokens": 50316,
            "cache_creation": {
              "ephemeral_5m_input_tokens": 0,
              "ephemeral_1h_input_tokens": 3431
            },
            "output_tokens": 5,
            "service_tier": "standard",
            "inference_geo": "global",
            "speed": "standard"
          },
          "input_transformations": [],
          "diagnostics": null,
          "context_management": null
        },
        "parent_tool_use_id": null,
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "uuid": "b071f81e-3843-40d8-80c8-f457008ad6c8",
        "timestamp": "2026-12-21T07:14:25.868Z",
        "request_id": "req_011CiETXh2yfDDvq1trs9y9A"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "content_block_stop",
          "index": 0
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "56b0d036-8892-4bfa-8f73-229616126cb5",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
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
            "cache_creation_input_tokens": 3431,
            "cache_read_input_tokens": 50316,
            "output_tokens": 5,
            "output_tokens_details": {
              "thinking_tokens": 0
            },
            "iterations": [
              {
                "input_tokens": 2,
                "output_tokens": 5,
                "cache_read_input_tokens": 50316,
                "cache_creation_input_tokens": 3431,
                "cache_creation": {
                  "ephemeral_5m_input_tokens": 0,
                  "ephemeral_1h_input_tokens": 3431
                },
                "type": "message"
              }
            ]
          },
          "context_management": {
            "applied_edits": []
          }
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "a561ac12-5196-4ff2-b157-3771392c2495",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
      }
    },
    {
      "sdk": {
        "type": "stream_event",
        "event": {
          "type": "message_stop"
        },
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "parent_tool_use_id": null,
        "uuid": "b24908de-3497-4ec6-91e6-25a693397cbd",
        "api_message_id": "msg_011CiETXhBf8CtnvrNc61J4p"
      }
    },
    {
      "sdk": {
        "duration_api_ms": 4141,
        "stop_reason": "end_turn",
        "session_id": "088b3a0e-d6e9-4c3e-9cdd-1faeaa5ddf86",
        "total_cost_usd": 0.17339090000000001,
        "usage": {
          "input_tokens": 6,
          "cache_creation_input_tokens": 40174,
          "cache_read_input_tokens": 96984,
          "output_tokens": 285,
          "output_tokens_details": {
            "thinking_tokens": 0
          },
          "server_tool_use": {
            "web_search_requests": 0,
            "web_fetch_requests": 0
          },
          "service_tier": "standard",
          "cache_creation": {
            "ephemeral_1h_input_tokens": 40174,
            "ephemeral_5m_input_tokens": 0
          },
          "inference_geo": "global",
          "iterations": [
            {
              "input_tokens": 2,
              "output_tokens": 5,
              "cache_read_input_tokens": 50316,
              "cache_creation_input_tokens": 3431,
              "cache_creation": {
                "ephemeral_5m_input_tokens": 0,
                "ephemeral_1h_input_tokens": 3431
              },
              "type": "message"
            }
          ],
          "speed": "standard",
          "fallback_credit": null
        },
        "modelUsage": {
          "claude-haiku-5-5": {
            "inputTokens": 1240,
            "outputTokens": 21,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013450000000000002,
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
            "inputTokens": 6,
            "outputTokens": 285,
            "cacheReadInputTokens": 96984,
            "cacheCreationInputTokens": 40174,
            "webSearchRequests": 0,
            "costUSD": 0.1732564,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 40174,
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
        "num_turns": 3,
        "subtype": "success",
        "api_error_status": null,
        "result": "Done.",
        "ttft_ms": 1308,
        "type": "result",
        "duration_ms": 3706,
        "uuid": "14441fde-e6ba-439c-960c-b79206433ab2",
        "begun_message_ids": [
          "msg_011CiETXUgqHgTokee3T4MPo",
          "msg_011CiETXZvbhABVc1eurS7jK",
          "msg_011CiETXhBf8CtnvrNc61J4p"
        ],
        "ttft_stream_ms": 847,
        "time_to_request_ms": 64,
        "first_content_frame_ms": 848,
        "queued_turn_count": 0,
        "result_index": 0,
        "model_usage_since_last_result": {
          "claude-haiku-5-5": {
            "inputTokens": 1240,
            "outputTokens": 21,
            "cacheReadInputTokens": 0,
            "cacheCreationInputTokens": 0,
            "webSearchRequests": 0,
            "costUSD": 0.00013450000000000002,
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
            "inputTokens": 6,
            "outputTokens": 285,
            "cacheReadInputTokens": 96984,
            "cacheCreationInputTokens": 40174,
            "webSearchRequests": 0,
            "costUSD": 0.1732564,
            "contextWindow": 1000000,
            "maxOutputTokens": 128000,
            "thinkingTokens": 0,
            "cacheCreationEphemeral5mInputTokens": 0,
            "cacheCreationEphemeral1hInputTokens": 40174,
            "canonicalModel": "claude-sonnet-5-5",
            "provider": "firstParty",
            "costBasis": "list"
          }
        },
        "credential_expires_at": "2027-01-01T00:00:00.000Z",
        "written_at": "2026-12-21T07:14:25.988Z"
      }
    }
  ]
});
