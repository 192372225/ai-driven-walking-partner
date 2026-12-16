import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';

class ChatScreen extends ConsumerStatefulWidget {
  final String sessionId;
  const ChatScreen({super.key, required this.sessionId});

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final TextEditingController _textController = TextEditingController();
  final List<Map<String, dynamic>> _messages = [
    {
      'id': 'm1',
      'sender': 'partner',
      'text': 'Hi! I am at Metro Gate 2 near the coffee shop.',
      'time': '18:32',
      'isEmergency': false,
    },
    {
      'id': 'm2',
      'sender': 'me',
      'text': 'Great! Crossing the pedestrian crossing now, see you in 1 minute.',
      'time': '18:33',
      'isEmergency': false,
    },
  ];

  final List<String> _quickTemplates = [
    'I arrived at meeting point',
    'Delayed by 2 mins',
    'I see you now',
    'Please wait here',
    'Heading inside station',
  ];

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }

  Future<void> _sendMessage(String text, {bool isEmergency = false}) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    _textController.clear();

    final user = FirebaseAuth.instance.currentUser;
    if (user != null) {
      try {
        await FirebaseFirestore.instance
            .collection('messages')
            .doc(widget.sessionId)
            .collection('msgs')
            .add({
          'senderUid': user.uid,
          'text': trimmed,
          'isEmergency': isEmergency,
          'readBy': [user.uid],
          'createdAt': FieldValue.serverTimestamp(),
        });
        return;
      } catch (_) {}
    }

    setState(() {
      _messages.add({
        'id': 'm_${DateTime.now().millisecondsSinceEpoch}',
        'sender': 'me',
        'text': trimmed,
        'time': '${DateTime.now().hour.toString().padLeft(2, '0')}:${DateTime.now().minute.toString().padLeft(2, '0')}',
        'isEmergency': isEmergency,
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: const [
            Text('Ananya Sharma', style: TextStyle(fontSize: 16)),
            Text('Session Walking Partner • Encrypted Chat', style: TextStyle(fontSize: 11, color: Colors.green)),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.report_problem_outlined, color: Colors.redAccent),
            tooltip: 'Report Inappropriate Conduct',
            onPressed: () {
              showDialog(
                context: context,
                builder: (context) => AlertDialog(
                  title: const Text('Safety Report'),
                  content: const Text(
                    'Do you want to report suspicious conduct? Your identity is completely protected, and our safety team and admin will review the session immediately.',
                  ),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
                      onPressed: () async {
                        Navigator.pop(context);
                        final user = FirebaseAuth.instance.currentUser;
                        if (user != null) {
                          try {
                            await FirebaseFirestore.instance.collection('reports').add({
                              'reporterUid': user.uid,
                              'sessionId': widget.sessionId,
                              'reason': 'Inappropriate conduct in session chat',
                              'status': 'pending',
                              'createdAt': FieldValue.serverTimestamp(),
                            });
                          } catch (_) {}
                        }
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Report filed. Walking session flagged.')),
                          );
                        }
                      },
                      child: const Text('Submit Report', style: TextStyle(color: Colors.white)),
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Safety Banner
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            color: AppTheme.primaryTeal.withOpacity(0.08),
            child: Row(
              children: const [
                Icon(Icons.lock_clock_outlined, size: 16, color: AppTheme.primaryTeal),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Chat is active exclusively during the authorized walking session.',
                    style: TextStyle(fontSize: 11, color: AppTheme.primaryTeal, fontWeight: FontWeight.w500),
                  ),
                ),
              ],
            ),
          ),

          // Message List
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: _messages.length,
              itemBuilder: (context, index) {
                final msg = _messages[index];
                final isMe = msg['sender'] == 'me';
                final isEmergency = msg['isEmergency'] == true;

                return Align(
                  alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.75),
                    decoration: BoxDecoration(
                      color: isEmergency
                          ? Colors.red.shade700
                          : isMe
                              ? AppTheme.primaryTeal
                              : Theme.of(context).cardColor,
                      borderRadius: BorderRadius.only(
                        topLeft: const Radius.circular(16),
                        topRight: const Radius.circular(16),
                        bottomLeft: isMe ? const Radius.circular(16) : Radius.zero,
                        bottomRight: isMe ? Radius.zero : const Radius.circular(16),
                      ),
                      boxShadow: [
                        BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 4, offset: const Offset(0, 2)),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: isMe ? CrossAxisAlignment.end : CrossAxisAlignment.start,
                      children: [
                        Text(
                          msg['text'],
                          style: TextStyle(
                            color: isMe || isEmergency ? Colors.white : Theme.of(context).textTheme.bodyLarge?.color,
                            fontSize: 14,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          msg['time'],
                          style: TextStyle(
                            color: isMe || isEmergency ? Colors.white70 : Colors.grey,
                            fontSize: 10,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),

          // Quick Templates Bar
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            child: Row(
              children: _quickTemplates.map((template) {
                return Padding(
                  padding: const EdgeInsets.only(right: 6.0),
                  child: ActionChip(
                    label: Text(template, style: const TextStyle(fontSize: 11)),
                    backgroundColor: Theme.of(context).cardColor,
                    onPressed: () => _sendMessage(template),
                  ),
                );
              }).toList(),
            ),
          ),

          // Input Bar
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Theme.of(context).cardColor,
              boxShadow: [
                BoxShadow(color: Colors.black.withOpacity(0.05), blurRadius: 4, offset: const Offset(0, -2)),
              ],
            ),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _textController,
                    decoration: const InputDecoration(
                      hintText: 'Type a message...',
                      border: InputBorder.none,
                      contentPadding: EdgeInsets.symmetric(horizontal: 12),
                    ),
                    onSubmitted: (val) => _sendMessage(val),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.send_rounded, color: AppTheme.primaryTeal),
                  onPressed: () => _sendMessage(_textController.text),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
